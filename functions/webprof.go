package forum

import (
	"database/sql"
	"encoding/json"
	"log"
	"net/http"
	"sync"
	"time"

	"github.com/gorilla/websocket"
)

var (
	// Configure the upgrader
	upgrader = websocket.Upgrader{
		ReadBufferSize:  1024,
		WriteBufferSize: 1024,
		CheckOrigin: func(r *http.Request) bool {
			origin := r.Header.Get("Origin")
			return origin == "http://localhost:3000"
		},
	}

	// Global variables for managing clients
	clients   = make(map[*Client]bool)
	clientsMu sync.RWMutex // Using RWMutex for better concurrency
	
	// Map to track processed messages to prevent duplicates
	// Key format: "clientMessageId-senderId-groupId" or "clientMessageId-senderId-receiverId"
	processedMessages = make(map[string]bool)
	processedMsgMu    sync.RWMutex // Using RWMutex for better concurrency
)

// Using existing Client and Message types from structs.go

// HandleProfileWebSocket handles WebSocket connections for the profile page
func HandleProfileWebSocket(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		log.Printf("Error upgrading to WebSocket: %v", err)
		return
	}

	// Get session from cookie
	cookie, err := r.Cookie("session_id")
	if err != nil {
		log.Printf("No session cookie found: %v", err)
		conn.WriteMessage(websocket.TextMessage, []byte(`{"type":"error","content":"Authentication required"}`))
		conn.Close()
		return
	}

	// Validate session
	session, err := ValidateSession(db, cookie.Value)
	if err != nil {
		log.Printf("Invalid session: %v", err)
		conn.WriteMessage(websocket.TextMessage, []byte(`{"type":"error","content":"Invalid session"}`))
		conn.Close()
		return
	}

	client := NewClient(session.UserID, conn, cookie.Value)

	clientsMu.Lock()
	clients[client] = true
	clientsMu.Unlock()

	// Set user as online
	SetUserOnline(db, client.UserID)

	// Send initial state
	sendProfileOnlineUsers(db, client)

	// Handle WebSocket connection
	handleProfileMessages(db, client)
}

func handleProfileMessages(db *sql.DB, client *Client) {
	defer func() {
		clientsMu.Lock()
		delete(clients, client)
		clientsMu.Unlock()
		
		// Set user as offline
		SetUserOffline(db, client.UserID)
		
		client.Connection.Close()
	}()

	client.Connection.SetReadLimit(512 * 1024) // 512KB max message size
	client.Connection.SetReadDeadline(time.Now().Add(60 * time.Second))
	
	client.Connection.SetPongHandler(func(string) error {
		client.Connection.SetReadDeadline(time.Now().Add(60 * time.Second))
		return nil
	})

	// Start ping ticker
	ticker := time.NewTicker(30 * time.Second)
	go func() {
		defer ticker.Stop()
		for range ticker.C {
			client.mu.Lock()
			err := client.Connection.WriteMessage(websocket.PingMessage, nil)
			client.mu.Unlock()
			if err != nil {
				return
			}
		}
	}()

	for {
		_, payload, err := client.Connection.ReadMessage()
		if err != nil {
			if websocket.IsUnexpectedCloseError(err, websocket.CloseGoingAway, websocket.CloseAbnormalClosure) {
				log.Printf("WebSocket error: %v", err)
			}
			break
		}

		var msg Message
		if err := json.Unmarshal(payload, &msg); err != nil {
			log.Printf("Error parsing message: %v", err)
			continue
		}

		// Handle different message types
		switch msg.Type {
		case "ping":
			client.mu.Lock()
			client.Connection.WriteMessage(websocket.TextMessage, []byte(`{"type":"pong"}`))
			client.mu.Unlock()
		case "comment_like":
			handleCommentLike(db, client, msg.Content)
		case "comment_dislike":
			handleCommentDislike(db, client, msg.Content)
		case "post_like":
			handlePostLike(db, client, msg.Content)
		case "post_comment":
			handlePostComment(db, client, msg.Content)
		case "notification_read":
			handleNotificationRead(db, client, msg.Content)
		case "follow":
			handleFollowEvent(db, client, msg.Content)
		}
	}
}

func sendProfileOnlineUsers(db *sql.DB, client *Client) {
	// Send online users list
	rows, err := db.Query("SELECT id, username FROM users WHERE is_online = 1")
	if err != nil {
		log.Printf("Error getting online users: %v", err)
		return
	}
	defer rows.Close()

	var users []map[string]interface{}
	for rows.Next() {
		var id int
		var username string
		if err := rows.Scan(&id, &username); err != nil {
			log.Printf("Error scanning user row: %v", err)
			continue
		}
		users = append(users, map[string]interface{}{
			"id":       id,
			"username": username,
		})
	}

	msg := Message{
		Type: "online_users",
		Content: map[string]interface{}{
			"users": users,
		},
	}

	payload := encodeMessage(msg)
	if payload != nil {
		client.mu.Lock()
		client.Connection.WriteMessage(websocket.TextMessage, payload)
		client.mu.Unlock()
	}
}

func encodeMessage(msg Message) []byte {
	payload, err := json.Marshal(msg)
	if err != nil {
		log.Printf("Error marshaling message: %v", err)
		return nil
	}
	return payload
}

func handleCommentLike(db *sql.DB, client *Client, content interface{}) {
	data, ok := content.(map[string]interface{})
	if !ok {
		log.Printf("Invalid content format for comment like")
		return
	}

	commentID, ok := data["comment_id"].(float64)
	if !ok {
		log.Printf("Invalid comment_id format")
		return
	}

	// Check if the comment exists
	var exists bool
	err := db.QueryRow("SELECT EXISTS(SELECT 1 FROM comments WHERE comment_id = ?)", int(commentID)).Scan(&exists)
	if err != nil {
		sendErrorMessage(client, "Database error")
		return
	}
	if !exists {
		sendErrorMessage(client, "Comment not found")
		return
	}

	// Start a transaction
	tx, err := db.Begin()
	if err != nil {
		sendErrorMessage(client, "Database error")
		return
	}
	defer tx.Rollback()

	// Check if user already liked/disliked the comment
	var isLiked bool
	err = tx.QueryRow(`
		SELECT EXISTS(
			SELECT 1 FROM comment_likes 
			WHERE comment_id = ? AND user_id = ? AND is_like = true
		)
	`, commentID, client.UserID).Scan(&isLiked)
	if err != nil {
		sendErrorMessage(client, "Database error")
		return
	}

	if isLiked {
		// If already liked, remove the like
		_, err = tx.Exec(`
			DELETE FROM comment_likes 
			WHERE comment_id = ? AND user_id = ?
		`, commentID, client.UserID)
	} else {
		// Remove any existing dislike first
		_, err = tx.Exec(`
			DELETE FROM comment_likes 
			WHERE comment_id = ? AND user_id = ? AND is_like = false
		`, commentID, client.UserID)
		if err != nil {
			sendErrorMessage(client, "Database error")
			return
		}

		// Add the like
		_, err = tx.Exec(`
			INSERT INTO comment_likes (comment_id, user_id, is_like)
			VALUES (?, ?, true)
		`, commentID, client.UserID)
	}

	if err != nil {
		sendErrorMessage(client, "Database error")
		return
	}

	// Get updated counts
	var likeCount, dislikeCount int
	err = tx.QueryRow(`
		SELECT 
			COUNT(*) FILTER (WHERE is_like = true) as likes,
			COUNT(*) FILTER (WHERE is_like = false) as dislikes
		FROM comment_likes 
		WHERE comment_id = ?
	`, commentID).Scan(&likeCount, &dislikeCount)
	if err != nil {
		sendErrorMessage(client, "Error counting reactions")
		return
	}

	// Commit the transaction
	if err := tx.Commit(); err != nil {
		sendErrorMessage(client, "Database error")
		return
	}

	// Determine the user's current reaction
	var userReaction string
	if isLiked {
		userReaction = "none" // We removed the like
	} else {
		userReaction = "like" // We added a like
	}

	// Broadcast the update to all connected clients
	msg := Message{
		Type: "comment_like_update",
		Content: map[string]interface{}{
			"comment_id":     commentID,
			"likes":         likeCount,
			"dislikes":     dislikeCount,
			"user_reaction": userReaction,
		},
	}
	BroadcastToAll(msg)
}

func handleCommentDislike(db *sql.DB, client *Client, content interface{}) {
	data, ok := content.(map[string]interface{})
	if !ok {
		log.Printf("Invalid content format for comment dislike")
		return
	}

	commentID, ok := data["comment_id"].(float64)
	if !ok {
		log.Printf("Invalid comment_id format")
		return
	}

	// Check if the comment exists
	var exists bool
	err := db.QueryRow("SELECT EXISTS(SELECT 1 FROM comments WHERE comment_id = ?)", int(commentID)).Scan(&exists)
	if err != nil {
		sendErrorMessage(client, "Database error")
		return
	}
	if !exists {
		sendErrorMessage(client, "Comment not found")
		return
	}

	// Start a transaction
	tx, err := db.Begin()
	if err != nil {
		sendErrorMessage(client, "Database error")
		return
	}
	defer tx.Rollback()

	// Check if user already disliked the comment
	var isDisliked bool
	err = tx.QueryRow(`
		SELECT EXISTS(
			SELECT 1 FROM comment_likes 
			WHERE comment_id = ? AND user_id = ? AND is_like = false
		)
	`, commentID, client.UserID).Scan(&isDisliked)
	if err != nil {
		sendErrorMessage(client, "Database error")
		return
	}

	if isDisliked {
		// If already disliked, remove the dislike
		_, err = tx.Exec(`
			DELETE FROM comment_likes 
			WHERE comment_id = ? AND user_id = ?
		`, commentID, client.UserID)
	} else {
		// Remove any existing like first
		_, err = tx.Exec(`
			DELETE FROM comment_likes 
			WHERE comment_id = ? AND user_id = ? AND is_like = true
		`, commentID, client.UserID)
		if err != nil {
			sendErrorMessage(client, "Database error")
			return
		}

		// Add the dislike
		_, err = tx.Exec(`
			INSERT INTO comment_likes (comment_id, user_id, is_like)
			VALUES (?, ?, false)
		`, commentID, client.UserID)
	}

	if err != nil {
		sendErrorMessage(client, "Database error")
		return
	}

	// Get updated counts
	var likeCount, dislikeCount int
	err = tx.QueryRow(`
		SELECT 
			COUNT(*) FILTER (WHERE is_like = true) as likes,
			COUNT(*) FILTER (WHERE is_like = false) as dislikes
		FROM comment_likes 
		WHERE comment_id = ?
	`, commentID).Scan(&likeCount, &dislikeCount)
	if err != nil {
		sendErrorMessage(client, "Error counting reactions")
		return
	}

	// Commit the transaction
	if err := tx.Commit(); err != nil {
		sendErrorMessage(client, "Database error")
		return
	}

	// Determine the user's current reaction
	var userReaction string
	if isDisliked {
		userReaction = "none" // We removed the dislike
	} else {
		userReaction = "dislike" // We added a dislike
	}

	// Broadcast the update to all connected clients
	msg := Message{
		Type: "comment_like_update",
		Content: map[string]interface{}{
			"comment_id":     commentID,
			"likes":         likeCount,
			"dislikes":     dislikeCount,
			"user_reaction": userReaction,
		},
	}
	BroadcastToAll(msg)
}

func handlePostLike(db *sql.DB, client *Client, content interface{}) {
	// TO DO: implement post like handling
}

func handlePostComment(db *sql.DB, client *Client, content interface{}) {
	// TO DO: implement post comment handling
}

func handleNotificationRead(db *sql.DB, client *Client, content interface{}) {
	// TO DO: implement notification read handling
}

func handleFollowEvent(db *sql.DB, client *Client, content interface{}) {
	data, ok := content.(map[string]interface{})
	if !ok {
		log.Printf("Invalid content format for follow event")
		return
	}

	targetUserID, ok := data["targetUserId"].(float64)
	if !ok {
		log.Printf("Invalid targetUserId format")
		return
	}

	action, ok := data["action"].(string)
	if !ok {
		log.Printf("Invalid action format")
		return
	}

	// Process follow/unfollow action
	var status string
	if action == "follow" {
		status = "pending" // or "accepted" depending on privacy settings
	} else if action == "unfollow" {
		status = "none"
	} else {
		log.Printf("Invalid follow action: %s", action)
		return
	}

	// Broadcast the follow event
	BroadcastFollowEvent(db, client.UserID, int(targetUserID), status)
}

func BroadcastFollowEvent(db *sql.DB, followerID, targetUserID int, status string) {
	// Get usernames for both users
	var followerUsername, targetUsername string
	err := db.QueryRow("SELECT nickname FROM users WHERE user_id = ?", followerID).Scan(&followerUsername)
	if err != nil {
		log.Printf("Error getting follower username: %v", err)
		return
	}

	err = db.QueryRow("SELECT nickname FROM users WHERE user_id = ?", targetUserID).Scan(&targetUsername)
	if err != nil {
		log.Printf("Error getting target username: %v", err)
		return
	}

	// Get the online status of both users
	var followerStatus, targetStatus string
	err = db.QueryRow("SELECT status FROM users WHERE user_id = ?", followerID).Scan(&followerStatus)
	if err != nil {
		log.Printf("Error getting follower status: %v", err)
		followerStatus = "offline" // Default to offline if error
	}
	
	err = db.QueryRow("SELECT status FROM users WHERE user_id = ?", targetUserID).Scan(&targetStatus)
	if err != nil {
		log.Printf("Error getting target status: %v", err)
		targetStatus = "offline" // Default to offline if error
	}
	
	// Create follow event message with status information
	msg := Message{
		Type: "follow",
		Content: map[string]interface{}{
			"followerUserId":   followerID,
			"followerUsername": followerUsername,
			"followerStatus":   followerStatus,
			"targetUserId":     targetUserID,
			"targetUsername":   targetUsername,
			"targetStatus":     targetStatus,
			"status":           status,
			"timestamp":        time.Now().Unix(),
			// Include the status of the other user based on who is receiving the message
			// This will be used by the frontend to immediately set the correct status
			"otherUserStatus":  "online", // Will be replaced for each recipient
		},
	}

	payload := encodeMessage(msg)
	if payload == nil {
		return
	}

	// Broadcast to all connected clients
	clientsMu.Lock()
	defer clientsMu.Unlock()

	for client := range clients {
		// Send to both the follower and the target user
		if client.UserID == followerID || client.UserID == targetUserID {
			client.mu.Lock()
			client.Connection.WriteMessage(websocket.TextMessage, payload)
			client.mu.Unlock()
		}
	}
}
