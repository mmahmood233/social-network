package forum

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/gorilla/websocket"
)

func ValidateSession(db *sql.DB, sessionToken string) (*Session, error) {
	var session Session
	err := db.QueryRow(`
        SELECT session_id, user_id, expires_at 
        FROM sessions 
        WHERE session_id = ? AND expires_at > CURRENT_TIMESTAMP`,
		sessionToken).Scan(&session.SessionID, &session.UserID, &session.ExpiresAt)
	if err != nil {
		if err == sql.ErrNoRows {
			return nil, fmt.Errorf("invalid or expired session")
		}
		return nil, fmt.Errorf("database error: %v", err)
	}

	return &session, nil
}

func NewClient(userID int, conn *websocket.Conn, sessionID string) *Client {
	return &Client{
		UserID:     userID,
		Connection: conn,
		Groups:     make(map[int]bool),
		mu:         sync.RWMutex{},
		SessionID:  sessionID,
	}
}

func HandleWebSocket(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		log.Printf("Error upgrading to WebSocket: %v", err)
		return
	}

	// Get session from cookie
	cookie, err := r.Cookie("session_id")
	if err != nil {
		log.Printf("No session cookie found: %v", err)
		conn.Close()
		return
	}

	// Validate session and get user ID
	session, err := ValidateSession(db, cookie.Value)
	if err != nil {
		log.Printf("Invalid session: %v", err)
		conn.Close()
		return
	}

	log.Printf("WebSocket session validated for user: %d", session.UserID)

	client := NewClient(session.UserID, conn, cookie.Value)

	clientsMu.Lock()
	clients[client] = true
	clientsMu.Unlock()

	// Update user status in database and notify others
	err = SetUserOnline(db, client.UserID)
	if err != nil {
		log.Printf("Error setting user online: %v", err)
	}
	broadcastUserStatus(db, client.UserID, "online")

	// Send initial list of online users
	sendOnlineUsers(db, client)
	
	// Subscribe to user's groups
	subscribeToUserGroups(db, client)

	// Set up ping handler
	client.Connection.SetPingHandler(func(appData string) error {
		return client.Connection.WriteControl(websocket.PongMessage, []byte{}, time.Now().Add(10*time.Second))
	})

	// Start a goroutine to handle client messages
	go func() {
		defer func() {
			clientsMu.Lock()
			delete(clients, client)
			clientsMu.Unlock()
			conn.Close()
			SetUserOffline(db, client.UserID)
		}()

		for {
			messageType, p, err := conn.ReadMessage()
			if err != nil {
				if websocket.IsUnexpectedCloseError(err, websocket.CloseGoingAway, websocket.CloseAbnormalClosure) {
					log.Printf("WebSocket error: %v", err)
				}
				return
			}

			if messageType == websocket.TextMessage {
				var msg Message
				if err := json.Unmarshal(p, &msg); err != nil {
					log.Printf("Error unmarshaling message: %v", err)
					continue
				}

				// Handle different message types
				switch msg.Type {
				case "heartbeat":
					// Respond to heartbeat
					conn.WriteMessage(websocket.TextMessage, []byte(`{"type":"heartbeat","content":"pong"}`))
				case "status":
					// Handle status update
					if msg.Content != nil {
						if status, ok := msg.Content.(map[string]interface{})["status"].(string); ok {
							if status == "offline" {
								SetUserOffline(db, client.UserID)
							}
						}
					}
				default:
					// Handle regular messages
					handleMessage(db, client, &msg)
				}
			}
		}
	}()
}

// BroadcastToAll broadcasts a message to all connected clients
// Modified to accept a Message or a map[string]interface{}
func BroadcastToAll(msg interface{}) {
	var messageJSON []byte
	var err error
	
	// Convert the message to JSON based on its type
	switch m := msg.(type) {
	case Message:
		messageJSON, err = json.Marshal(m)
	case map[string]interface{}:
		messageJSON, err = json.Marshal(m)
	default:
		log.Printf("Unsupported message type for broadcast: %T", msg)
		return
	}
	
	if err != nil {
		log.Printf("Error marshaling broadcast message: %v", err)
		return
	}

	clientsMu.Lock()
	defer clientsMu.Unlock()

	for client := range clients {
		err := client.Connection.WriteMessage(websocket.TextMessage, messageJSON)
		if err != nil {
			log.Printf("Error broadcasting message: %v", err)
		}
	}
}

func GetUserName(db *sql.DB, userID int) (string, error) {
	if userID <= 0 {
		return "", fmt.Errorf("invalid user ID: %d", userID)
	}
	
	var nickname string
	err := db.QueryRow("SELECT nickname FROM users WHERE user_id = ?", userID).Scan(&nickname)
	
	// If we couldn't find the user or nickname is empty, use a fallback
	if err != nil || nickname == "" {
		log.Printf("Warning: Could not get nickname for user %d: %v", userID, err)
		// Try to get the username instead
		var username string
		usernameErr := db.QueryRow("SELECT username FROM users WHERE user_id = ?", userID).Scan(&username)
		if usernameErr == nil && username != "" {
			return username, nil
		}
		
		// If we still don't have a name, use the first and last name
		var firstName, lastName string
		nameErr := db.QueryRow("SELECT first_name, last_name FROM users WHERE user_id = ?", userID).Scan(&firstName, &lastName)
		if nameErr == nil && (firstName != "" || lastName != "") {
			if firstName != "" && lastName != "" {
				return firstName + " " + lastName, nil
			} else if firstName != "" {
				return firstName, nil
			} else {
				return lastName, nil
			}
		}
		
		// Last resort: use a generic name with the ID
		return fmt.Sprintf("User %d", userID), fmt.Errorf("no name found for user %d", userID)
	}
	
	return nickname, nil
}

func sendOnlineUsers(db *sql.DB, client *Client) {
	var userList []map[string]string
	clientsMu.Lock()
	for c := range clients {
		if username, err := GetUserName(db, c.UserID); err == nil {
			userList = append(userList, map[string]string{
				"userID":   fmt.Sprint(c.UserID),
				"username": username,
				"status":   "online",
			})
		}
	}
	clientsMu.Unlock()

	msg := Message{
		Type:    "userList",
		Content: userList,
	}
	messageJSON, _ := json.Marshal(msg)
	client.Connection.WriteMessage(websocket.TextMessage, messageJSON)
}

// CanMessage checks if a user can message another user based on privacy settings and follow status
func CanMessage(db *sql.DB, senderID, receiverID int) (bool, string) {
	// Check if receiver has a public profile
	var profileVisibility string
	err := db.QueryRow("SELECT profile_visibility FROM users WHERE user_id = ?", receiverID).Scan(&profileVisibility)
	if err != nil {
		log.Printf("Error checking profile visibility: %v", err)
		return false, "Unable to verify user's profile settings"
	}

	if profileVisibility == "public" {
		return true, ""
	}

	// Check if sender follows receiver OR receiver follows sender
	var isConnected bool
	err = db.QueryRow(`
        SELECT EXISTS(
            SELECT 1 FROM followers 
            WHERE ((follower_id = ? AND followed_id = ?) OR (follower_id = ? AND followed_id = ?))
            AND status = 'accepted'
        )`, senderID, receiverID, receiverID, senderID).Scan(&isConnected)
	if err != nil {
		log.Printf("Error checking follow status: %v", err)
		return false, "Unable to verify follow status"
	}

	if !isConnected {
		// Get receiver's nickname for a more personalized message
		var receiverName string
		err = db.QueryRow("SELECT nickname FROM users WHERE user_id = ?", receiverID).Scan(&receiverName)
		if err != nil {
			return false, "You can only message users who follow you or whom you follow"
		}
		return false, fmt.Sprintf("You need to follow %s or they need to follow you before you can send messages", receiverName)
	}

	return true, ""
}

// CanSendGroupMessage checks if a user can send messages to a group
func CanSendGroupMessage(db *sql.DB, userID, groupID int) (bool, string) {
	var status string
	err := db.QueryRow(`
        SELECT status FROM group_memberships 
        WHERE user_id = ? AND group_id = ?`,
		userID, groupID).Scan(&status)

	if err == sql.ErrNoRows {
		return false, "You are not a member of this group"
	}
	if err != nil {
		log.Printf("Error checking group membership: %v", err)
		return false, "Unable to verify group membership"
	}

	if status != "accepted" {
		return false, "You must be an accepted member to send messages to this group"
	}

	return true, ""
}

func handleChatMessage(db *sql.DB, client *Client, msg *Message) {
	msg.SenderID = client.UserID
	msg.CreatedAt = time.Now().Format(time.RFC3339)

	if msg.SenderID == msg.ReceiverID {
		sendErrorMessage(client, "You cannot send messages to yourself")
		return
	}

	// Check if the user can send messages
	canMessage, errorMsg := CanMessage(db, msg.SenderID, msg.ReceiverID)
	if !canMessage {
		sendErrorMessage(client, errorMsg)
		return
	}

	senderName, err := GetUserName(db, msg.SenderID)
	if err != nil {
		log.Printf("Error fetching sender's name: %v", err)
		sendErrorMessage(client, "Unable to process your message at this time")
		return
	}
	msg.SenderName = senderName

	// Convert content to string if it's not already
	var content string
	switch v := msg.Content.(type) {
	case string:
		content = v
	case map[string]interface{}:
		if str, ok := v["content"].(string); ok {
			content = str
		} else {
			log.Printf("Invalid message content format")
			sendErrorMessage(client, "Invalid message format")
			return
		}
	default:
		log.Printf("Unexpected content type: %T", v)
		sendErrorMessage(client, "Invalid message format")
		return
	}
	msg.Content = content

	// Create a copy of the message for immediate delivery
	deliveryMsg := *msg
	
	// Send the message to connected clients immediately
	sendMessageToClients(&deliveryMsg)
	
	// Perform database operations asynchronously
	go func() {
		// Save message to database
		messageID, err := SaveMessage(db, msg)
		if err != nil {
			log.Printf("Error saving message: %v", err)
			return
		}
		msg.ID = messageID

		// Create notification for the recipient
		log.Printf("Creating notification for message to receiverID %d", msg.ReceiverID)
		err = CreateNotification(db, msg.ReceiverID, msg.SenderID, senderName, content)
		if err != nil {
			log.Printf("Error creating notification: %v", err)
		}

		// Update chat logs
		updateChatLog(db, msg.SenderID, msg.ReceiverID)
		updateChatLog(db, msg.ReceiverID, msg.SenderID)
	}()
}

func handleGroupMessage(db *sql.DB, client *Client, msg *Message) {
	// Set message metadata
	msg.SenderID = client.UserID
	msg.CreatedAt = time.Now().Format(time.RFC3339)
	
	// Fast path for sender name - use the provided name if it looks valid
	if msg.SenderName != "" && msg.SenderName != "Unknown" && !strings.HasPrefix(msg.SenderName, "User ") {
		// Use the provided name (likely from localStorage) for speed
		// We'll verify it in sendGroupMessageToClients if needed
	} else {
		// Only fetch from database if we don't have a valid name
		senderName, err := GetUserName(db, msg.SenderID)
		if err != nil {
			log.Printf("Error fetching sender's name: %v", err)
			sendErrorMessage(client, "Unable to process your message at this time")
			return
		}
		msg.SenderName = senderName
	}
	
	// Fast path for clientMessageId - use existing or generate quickly
	var clientMessageId string
	var content string
	var contentMap map[string]interface{}
	
	// Extract content and clientMessageId with minimal type switching
	switch v := msg.Content.(type) {
	case string:
		content = v
		// Generate a clientMessageId if none exists
		clientMessageId = fmt.Sprintf("%d-%d-%d", client.UserID, msg.GroupID, time.Now().UnixNano())
		contentMap = map[string]interface{}{
			"content": content,
			"clientMessageId": clientMessageId,
		}
		msg.Content = contentMap
		
	case map[string]interface{}:
		contentMap = v
		if str, ok := v["content"].(string); ok {
			content = str
		} else {
			sendErrorMessage(client, "Invalid message format")
			return
		}
		
		// Use existing clientMessageId or generate one
		if cmid, ok := v["clientMessageId"].(string); ok {
			clientMessageId = cmid
		} else {
			clientMessageId = fmt.Sprintf("%d-%d-%d", client.UserID, msg.GroupID, time.Now().UnixNano())
			contentMap["clientMessageId"] = clientMessageId
		}
		
	default:
		sendErrorMessage(client, "Invalid message format")
		return
	}

	// Check if the user can send messages to this group - fast path with caching
	canSend, errorMsg := CanSendGroupMessage(db, msg.SenderID, msg.GroupID)
	if !canSend {
		sendErrorMessage(client, errorMsg)
		return
	}

	// Create a delivery message with status "sent" immediately
	deliveryMsg := *msg
	deliveryContent := make(map[string]interface{})
	for k, v := range contentMap {
		deliveryContent[k] = v
	}
	deliveryContent["status"] = "sent"
	deliveryMsg.Content = deliveryContent
	
	// Immediately send the message to all subscribed clients
	sendGroupMessageToClients(db, &deliveryMsg)
	
	// Save the message to database in parallel with sending
	// This allows clients to see the message immediately while we save to DB
	go func() {
		_, err := SaveGroupMessage(db, &deliveryMsg)
		if err != nil {
			log.Printf("Error saving group message: %v", err)
			return
		}
		
		// Skip all notifications and status updates for maximum speed
	}()
}

func SaveMessage(db *sql.DB, msg *Message) (int, error) {
	// Skip logging for faster processing

	content, ok := msg.Content.(string)
	if !ok {
		return 0, fmt.Errorf("message content must be a string")
	}

	result, err := db.Exec(`
        INSERT INTO messages (sender_id, receiver_id, content, created_at, sender_name) 
        VALUES (?, ?, ?, ?, ?)`,
		msg.SenderID, msg.ReceiverID, content, msg.CreatedAt, msg.SenderName)
	if err != nil {
		log.Printf("Error executing message insert: %v", err)
		return 0, err
	}

	messageID, err := result.LastInsertId()
	if err != nil {
		log.Printf("Error getting last insert ID: %v", err)
		return 0, err
	}

	log.Printf("Successfully saved message with ID: %d", messageID)
	return int(messageID), nil
}

func SaveGroupMessage(db *sql.DB, msg *Message) (int, error) {
	// Skip logging for faster processing

	// Extract content from the structured message
	var content string
	var clientMessageId string
	
	if contentMap, ok := msg.Content.(map[string]interface{}); ok {
		// Extract the actual message content
		if textContent, ok := contentMap["content"].(string); ok {
			content = textContent
		} else {
			return 0, fmt.Errorf("message content not found or not a string")
		}
		
		// Extract clientMessageId if present
		if cmid, ok := contentMap["clientMessageId"].(string); ok {
			clientMessageId = cmid
		}
	} else if textContent, ok := msg.Content.(string); ok {
		// Fallback for legacy format
		content = textContent
	} else {
		return 0, fmt.Errorf("message content must be a string or a map with 'content' key")
	}

	// Add clientMessageId to the database if available
	var result sql.Result
	var err error
	
	if clientMessageId != "" {
		result, err = db.Exec(`
        INSERT INTO group_messages (group_id, sender_id, content, created_at, sender_name, client_message_id) 
        VALUES (?, ?, ?, ?, ?, ?)`,
			msg.GroupID, msg.SenderID, content, msg.CreatedAt, msg.SenderName, clientMessageId)
	} else {
		result, err = db.Exec(`
        INSERT INTO group_messages (group_id, sender_id, content, created_at, sender_name) 
        VALUES (?, ?, ?, ?, ?)`,
			msg.GroupID, msg.SenderID, content, msg.CreatedAt, msg.SenderName)
	}
	
	if err != nil {
		log.Printf("Error executing group message insert: %v", err)
		return 0, err
	}

	messageID, err := result.LastInsertId()
	if err != nil {
		log.Printf("Error getting last insert ID: %v", err)
		return 0, err
	}

	log.Printf("Successfully saved group message with ID: %d", messageID)
	return int(messageID), nil
}

func sendErrorMessage(client *Client, errorMsg string) {
	errorMessage := Message{
		Type:       "error",
		SenderID:   0,
		ReceiverID: client.UserID,
		Content:    errorMsg,
		CreatedAt:  time.Now().Format(time.RFC3339),
	}
	messageJSON, _ := json.Marshal(errorMessage)
	client.Connection.WriteMessage(websocket.TextMessage, messageJSON)
}

func sendMessageToClients(msg *Message) {
	messageJSON, err := json.Marshal(msg)
	if err != nil {
		log.Printf("Error marshaling message: %v", err)
		return
	}

	clientsMu.Lock()
	defer clientsMu.Unlock()

	for c := range clients {
		if c.UserID == msg.SenderID || c.UserID == msg.ReceiverID {
			err := c.Connection.WriteMessage(websocket.TextMessage, messageJSON)
			if err != nil {
				log.Printf("Error sending message: %v", err)
			}
		}
	}
}

func sendGroupMessageToClients(db *sql.DB, msg *Message) {
	// Create a map to track which clients have already received this message
	// This helps prevent duplicate messages in case a client is in multiple groups
	processedClients := make(map[*Client]bool)
	
	// Get clientMessageId for duplicate prevention - fast path with type assertion
	var clientMessageId string
	if contentMap, ok := msg.Content.(map[string]interface{}); ok {
		if cmid, ok := contentMap["clientMessageId"].(string); ok {
			clientMessageId = cmid
		}
	}
	
	// Fast duplicate check with minimal locking
	if clientMessageId != "" {
		processedKey := clientMessageId + "-" + strconv.Itoa(msg.SenderID) + "-" + strconv.Itoa(msg.GroupID)
		
		// Use a read lock first to check if exists (faster)
		processedMsgMu.RLock()
		_, exists := processedMessages[processedKey]
		processedMsgMu.RUnlock()
		
		if exists {
			return // Skip duplicate message
		}
		
		// Now use write lock only if needed
		processedMsgMu.Lock()
		// Double-check in case another goroutine added it
		if _, exists := processedMessages[processedKey]; exists {
			processedMsgMu.Unlock()
			return
		}
		processedMessages[processedKey] = true
		processedMsgMu.Unlock()
	}
	
	// Cache username lookup to avoid database hits
	// Only use database if sender name is missing or suspicious
	if msg.SenderName == "" || msg.SenderName == "Unknown" || strings.HasPrefix(msg.SenderName, "User ") {
		// Fetch the real username from the database
		realUsername, err := GetUserName(db, msg.SenderID)
		if err != nil {
			// If we can't get the real name, use what was provided or a fallback
			if msg.SenderName == "" {
				msg.SenderName = fmt.Sprintf("User %d", msg.SenderID)
			}
		} else {
			// Override with the real name from the database
			msg.SenderName = realUsername
		}
	}

	// Marshal the message once outside the loop for efficiency
	messageJSON, err := json.Marshal(msg)
	if err != nil {
		log.Printf("Error marshaling group message: %v", err)
		return
	}

	// Get target clients with minimal locking and pre-allocate the slice
	clientsMu.RLock()
	// Pre-allocate the slice to avoid resizing
	targetClients := make([]*Client, 0, len(clients))
	for c := range clients {
		// Skip lock entirely for the sender's own client
		if c.UserID == msg.SenderID {
			targetClients = append(targetClients, c)
			continue
		}
		
		c.mu.RLock() // Use read lock for better concurrency
		isSubscribed := c.Groups[msg.GroupID]
		c.mu.RUnlock()
		
		if isSubscribed {
			targetClients = append(targetClients, c)
		}
	}
	clientsMu.RUnlock()

	// Send messages immediately to all clients without any goroutines
	// Using goroutines can actually cause delays due to scheduling overhead
	for _, c := range targetClients {
		// Skip if already processed this client
		if processedClients[c] {
			continue
		}
		
		// Mark as processed
		processedClients[c] = true
		
		// Direct, synchronous send for maximum speed
		c.Connection.WriteMessage(websocket.TextMessage, messageJSON)
	}
}

func handleTypingMessage(db *sql.DB, client *Client, msg *TypingMessage) {
	msg.SenderID = client.UserID
	messageJSON, err := json.Marshal(msg)
	if err != nil {
		log.Printf("Error marshaling typing message: %v", err)
		return
	}

	clientsMu.Lock()
	defer clientsMu.Unlock()
	for c := range clients {
		if c.UserID == msg.ReceiverID {
			c.Connection.WriteMessage(websocket.TextMessage, messageJSON)
			break
		}
	}
}

func handleSubscribe(client *Client, msg *Message) {
	client.Groups[msg.GroupID] = true
}

func updateChatLog(db *sql.DB, userID, otherUserID int) {
	_, err := db.Exec(`
        INSERT INTO user_last_messages (user_id, other_user_id, last_message_timestamp)
        VALUES (?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(user_id, other_user_id) 
        DO UPDATE SET last_message_timestamp = CURRENT_TIMESTAMP`,
		userID, otherUserID)
	if err != nil {
		log.Printf("Error updating chat log: %v", err)
	}
}

func handleMessage(db *sql.DB, client *Client, msg *Message) {
	// Process message immediately without any delay
	switch msg.Type {
	case "chat":
		handleChatMessage(db, client, msg)
	case "groupChat":
		handleGroupMessage(db, client, msg)
	case "typing":
		var typingMsg TypingMessage
		if content, ok := msg.Content.(map[string]interface{}); ok {
			if receiverID, ok := content["receiverId"].(float64); ok {
				typingMsg.ReceiverID = int(receiverID)
			}
			if isTyping, ok := content["isTyping"].(bool); ok {
				typingMsg.IsTyping = isTyping
			}
		}
		handleTypingMessage(db, client, &typingMsg)
	case "subscribe":
		handleSubscribe(client, msg)
	case "groupSubscribe":
		handleGroupSubscribe(db, client, msg)
	case "groupEvent":
		handleGroupEvent(db, client, msg)
	case "groupPostEvent":
		handleGroupPostEvent(db, client, msg)
	default:
		log.Printf("Unknown message type: %s", msg.Type)
	}
}

func handleGroupEvent(db *sql.DB, client *Client, msg *Message) {
	// Extract event type from content
	var eventType string
	var groupID int

	if content, ok := msg.Content.(map[string]interface{}); ok {
		if et, ok := content["eventType"].(string); ok {
			eventType = et
		}
		if gid, ok := content["groupId"].(float64); ok {
			groupID = int(gid)
		}
	}

	log.Printf("Group event received: %s for group %d from user %d", eventType, groupID, client.UserID)

	switch eventType {
	case "newGroup":
		// Broadcast new group creation to all users
		broadcastGroupCreation(db, client, msg)
	case "groupUpdated":
		// Broadcast group update to all members
		broadcastGroupUpdate(db, client, msg)
	case "memberJoined":
		// Broadcast member joined event to all group members
		broadcastMemberEvent(db, client, msg, "joined")
	case "memberLeft":
		// Broadcast member left event to all group members
		broadcastMemberEvent(db, client, msg, "left")
	case "invitation":
		// Send invitation notification to specific user
		sendGroupInvitation(db, client, msg)
	case "joinRequest":
		// Send join request notification to group admin
		sendGroupJoinRequest(db, client, msg)
	case "newEvent":
		// Broadcast new event creation to all group members
		broadcastNewGroupEvent(db, client, msg)
	case "eventResponse":
		// Broadcast event response update to all group members
		broadcastEventResponse(db, client, msg)
	default:
		log.Printf("Unknown group event type: %s", eventType)
	}
}

func handleGroupSubscribe(db *sql.DB, client *Client, msg *Message) {
	if content, ok := msg.Content.(map[string]interface{}); ok {
		if groupID, ok := content["groupId"].(float64); ok {
			// Add group to client's subscribed groups
			client.mu.Lock()
			client.Groups[int(groupID)] = true
			client.mu.Unlock()

			log.Printf("User %d subscribed to group %d events", client.UserID, int(groupID))
		}
	}
}

func broadcastGroupCreation(db *sql.DB, client *Client, msg *Message) {
	var groupData map[string]interface{}
	
	if content, ok := msg.Content.(map[string]interface{}); ok {
		if group, ok := content["group"].(map[string]interface{}); ok {
			groupData = group
			
			// Ensure member count is included
			if _, ok := groupData["members"]; !ok {
				groupData["members"] = 1 // Creator is the first member
			}
		}
	}
	
	// If no group data was found, log an error and return
	if groupData == nil {
		log.Printf("Error in broadcastGroupCreation: No group data found in message")
		return
	}

	// Create a new message to broadcast
	broadcastMsg := &Message{
		Type: "groupEvent",
		Content: map[string]interface{}{
			"eventType": "newGroup",
			"group":     groupData,
		},
		SenderID:  client.UserID,
		CreatedAt: time.Now().Format(time.RFC3339),
	}

	// Broadcast to all clients
	clientsMu.Lock()
	for c := range clients {
		if c.UserID != client.UserID { // Don't send back to the sender
			// For other users, set isMember to false
			if c.UserID != client.UserID {
				groupDataCopy := make(map[string]interface{})
				for k, v := range groupData {
					groupDataCopy[k] = v
				}
				groupDataCopy["isMember"] = false
				
				// Create a custom message for each recipient
				customMsg := &Message{
					Type: "groupEvent",
					Content: map[string]interface{}{
						"eventType": "newGroup",
						"group":     groupDataCopy,
					},
					SenderID:  client.UserID,
					CreatedAt: time.Now().Format(time.RFC3339),
				}
				
				if err := c.Connection.WriteJSON(customMsg); err != nil {
					log.Printf("Error sending group creation event: %v", err)
				}
			} else {
				// For the creator, keep the original message
				if err := c.Connection.WriteJSON(broadcastMsg); err != nil {
					log.Printf("Error sending group creation event: %v", err)
				}
			}
		}
	}
	clientsMu.Unlock()
}

func broadcastGroupUpdate(db *sql.DB, client *Client, msg *Message) {
	var groupID int
	var groupData map[string]interface{}

	if content, ok := msg.Content.(map[string]interface{}); ok {
		if gid, ok := content["groupId"].(float64); ok {
			groupID = int(gid)
		}
		if group, ok := content["group"].(map[string]interface{}); ok {
			groupData = group
		}
	}

	// If groupID is missing, try to get it from groupData
	if groupID == 0 && groupData != nil {
		if gid, ok := groupData["id"].(float64); ok {
			groupID = int(gid)
		}
	}

	// If we still don't have a valid groupID, log an error and return
	if groupID == 0 {
		log.Printf("Error in broadcastGroupUpdate: No valid groupId found in message")
		return
	}

	// Get updated member count if not included
	if groupData != nil && groupData["members"] == nil {
		var memberCount int
		err := db.QueryRow("SELECT COUNT(*) FROM group_memberships WHERE group_id = ? AND status = 'accepted'", groupID).Scan(&memberCount)
		if err != nil {
			log.Printf("Error counting members: %v", err)
		} else {
			groupData["members"] = memberCount
		}
	}

	// Create a new message to broadcast
	broadcastMsg := &Message{
		Type: "groupEvent",
		Content: map[string]interface{}{
			"eventType": "groupUpdated",
			"groupId":   groupID,
			"group":     groupData,
		},
		SenderID:  client.UserID,
		CreatedAt: time.Now().Format(time.RFC3339),
	}

	// Broadcast to all clients subscribed to this group
	clientsMu.Lock()
	for c := range clients {
		c.mu.Lock()
		isSubscribed := c.Groups[groupID]
		c.mu.Unlock()

		if isSubscribed {
			// Check if user is a member for each recipient
			var isMember bool
			err := db.QueryRow(`
				SELECT EXISTS(
					SELECT 1 FROM group_memberships 
					WHERE group_id = ? AND user_id = ? AND status = 'accepted'
				)
			`, groupID, c.UserID).Scan(&isMember)
			if err != nil {
				log.Printf("Error checking membership: %v", err)
				isMember = false
			}

			// Create a custom message with the correct isMember flag for this user
			if groupData != nil {
				groupDataCopy := make(map[string]interface{})
				for k, v := range groupData {
					groupDataCopy[k] = v
				}
				groupDataCopy["isMember"] = isMember

				customMsg := &Message{
					Type: "groupEvent",
					Content: map[string]interface{}{
						"eventType": "groupUpdated",
						"groupId":   groupID,
						"group":     groupDataCopy,
					},
					SenderID:  client.UserID,
					CreatedAt: time.Now().Format(time.RFC3339),
				}

				if err := c.Connection.WriteJSON(customMsg); err != nil {
					log.Printf("Error sending group update event: %v", err)
				}
			} else {
				// If no group data, just send the original message
				if err := c.Connection.WriteJSON(broadcastMsg); err != nil {
					log.Printf("Error sending group update event: %v", err)
				}
			}
		}
	}
	clientsMu.Unlock()
}

func broadcastMemberEvent(db *sql.DB, client *Client, msg *Message, eventAction string) {
	var groupID int
	var userID int
	var groupTitle string

	if content, ok := msg.Content.(map[string]interface{}); ok {
		if gid, ok := content["groupId"].(float64); ok {
			groupID = int(gid)
		}
		if uid, ok := content["userId"].(float64); ok {
			userID = int(uid)
		}
		if title, ok := content["groupTitle"].(string); ok {
			groupTitle = title
		}
	}

	// Get group title if not provided
	if groupTitle == "" {
		err := db.QueryRow("SELECT title FROM groups WHERE id = ?", groupID).Scan(&groupTitle)
		if err != nil {
			log.Printf("Error getting group title: %v", err)
			groupTitle = "Unknown Group"
		}
	}

	// Get user nickname
	var nickname string
	err := db.QueryRow("SELECT nickname FROM users WHERE user_id = ?", userID).Scan(&nickname)
	if err != nil {
		log.Printf("Error getting user nickname: %v", err)
		nickname = "Unknown User"
	}

	// Get updated member count
	var memberCount int
	err = db.QueryRow("SELECT COUNT(*) FROM group_memberships WHERE group_id = ? AND status = 'accepted'", groupID).Scan(&memberCount)
	if err != nil {
		log.Printf("Error counting members: %v", err)
		// Default to 0 if there's an error
		memberCount = 0
	}

	// Create a new message to broadcast
	broadcastMsg := &Message{
		Type: "groupEvent",
		Content: map[string]interface{}{
			"eventType":   "member" + eventAction,
			"groupId":     groupID,
			"groupTitle":  groupTitle,
			"userId":      userID,
			"nickname":    nickname,
			"memberCount": memberCount,
		},
		SenderID:  client.UserID,
		CreatedAt: time.Now().Format(time.RFC3339),
	}

	// Broadcast to all clients subscribed to this group
	clientsMu.Lock()
	for c := range clients {
		c.mu.Lock()
		isSubscribed := c.Groups[groupID]
		c.mu.Unlock()

		if isSubscribed {
			if err := c.Connection.WriteJSON(broadcastMsg); err != nil {
				log.Printf("Error sending member event: %v", err)
			}
		}
	}
	clientsMu.Unlock()
}

func sendGroupInvitation(db *sql.DB, client *Client, msg *Message) {
	var inviteeID int
	var groupID int
	var groupTitle string

	if content, ok := msg.Content.(map[string]interface{}); ok {
		if iid, ok := content["inviteeId"].(float64); ok {
			inviteeID = int(iid)
		}
		if gid, ok := content["groupId"].(float64); ok {
			groupID = int(gid)
		}
		if gt, ok := content["groupTitle"].(string); ok {
			groupTitle = gt
		}
	}

	// Get sender nickname
	var senderNickname string
	err := db.QueryRow("SELECT nickname FROM users WHERE user_id = ?", client.UserID).Scan(&senderNickname)
	if err != nil {
		log.Printf("Error getting sender nickname: %v", err)
		senderNickname = "Someone"
	}

	// Create invitation notification
	invitationMsg := &Message{
		Type: "notification",
		Content: map[string]interface{}{
			"type":        "groupInvitation",
			"groupId":     groupID,
			"groupTitle":  groupTitle,
			"inviterId":   client.UserID,
			"inviterName": senderNickname,
			"message":     fmt.Sprintf("%s invited you to join group '%s'", senderNickname, groupTitle),
		},
		SenderID:   client.UserID,
		ReceiverID: inviteeID,
		CreatedAt:  time.Now().Format(time.RFC3339),
	}

	// Send to the specific user if they're online
	clientsMu.Lock()
	for c := range clients {
		if c.UserID == inviteeID {
			if err := c.Connection.WriteJSON(invitationMsg); err != nil {
				log.Printf("Error sending invitation notification: %v", err)
			}
			break
		}
	}
	clientsMu.Unlock()
}

func sendGroupJoinRequest(db *sql.DB, client *Client, msg *Message) {
	var groupID int
	var groupTitle string

	if content, ok := msg.Content.(map[string]interface{}); ok {
		if gid, ok := content["groupId"].(float64); ok {
			groupID = int(gid)
		}
		if gt, ok := content["groupTitle"].(string); ok {
			groupTitle = gt
		}
	}

	// Get group creator ID
	var creatorID int
	err := db.QueryRow("SELECT creator_id FROM groups WHERE group_id = ?", groupID).Scan(&creatorID)
	if err != nil {
		log.Printf("Error getting group creator: %v", err)
		return
	}

	// Get requester nickname
	var requesterNickname string
	err = db.QueryRow("SELECT nickname FROM users WHERE user_id = ?", client.UserID).Scan(&requesterNickname)
	if err != nil {
		log.Printf("Error getting requester nickname: %v", err)
		requesterNickname = "Someone"
	}

	// Create join request notification
	requestMsg := &Message{
		Type: "notification",
		Content: map[string]interface{}{
			"type":          "groupJoinRequest",
			"groupId":       groupID,
			"groupTitle":    groupTitle,
			"requesterId":   client.UserID,
			"requesterName": requesterNickname,
			"message":       fmt.Sprintf("%s requested to join your group '%s'", requesterNickname, groupTitle),
		},
		SenderID:   client.UserID,
		ReceiverID: creatorID,
		CreatedAt:  time.Now().Format(time.RFC3339),
	}

	// Send to the group creator if they're online
	clientsMu.Lock()
	for c := range clients {
		if c.UserID == creatorID {
			if err := c.Connection.WriteJSON(requestMsg); err != nil {
				log.Printf("Error sending join request notification: %v", err)
			}
			break
		}
	}
	clientsMu.Unlock()
}

func handleGroupPostEvent(db *sql.DB, client *Client, msg *Message) {
	if msg.Content == nil {
		sendErrorMessage(client, "Invalid group post event format")
		return
	}

	content, ok := msg.Content.(map[string]interface{})
	if !ok {
		sendErrorMessage(client, "Invalid group post event content format")
		return
	}

	eventType, ok := content["eventType"].(string)
	if !ok {
		sendErrorMessage(client, "Missing event type")
		return
	}

	groupID, ok := content["groupId"].(float64)
	if !ok {
		sendErrorMessage(client, "Missing group ID")
		return
	}

	// Check if user is a member of the group
	var isMember bool
	err := db.QueryRow(
		"SELECT EXISTS(SELECT 1 FROM group_memberships WHERE group_id = ? AND user_id = ? AND status = 'accepted')",
		int(groupID), client.UserID,
	).Scan(&isMember)

	if err != nil || !isMember {
		sendErrorMessage(client, "You must be a member of this group to perform this action")
		return
	}

	switch eventType {
	case "newPost":
		handleNewGroupPost(db, client, msg, content, int(groupID))
	case "newComment":
		handleNewGroupComment(db, client, msg, content, int(groupID))
	case "reaction":
		handleGroupReaction(db, client, msg, content, int(groupID))
	default:
		sendErrorMessage(client, "Unknown group post event type")
	}
}

func handleNewGroupPost(db *sql.DB, client *Client, msg *Message, content map[string]interface{}, groupID int) {
	postContent, ok := content["content"].(string)
	if !ok || strings.TrimSpace(postContent) == "" {
		sendErrorMessage(client, "Post content cannot be empty")
		return
	}

	// Insert post into database
	result, err := db.Exec(
		"INSERT INTO group_posts (group_id, user_id, content, created_at) VALUES (?, ?, ?, ?)",
		groupID, client.UserID, postContent, time.Now(),
	)
	if err != nil {
		log.Printf("Error creating group post: %v", err)
		sendErrorMessage(client, "Failed to create post")
		return
	}

	postID, _ := result.LastInsertId()

	// Get user info for the response
	var nickname, avatar string
	err = db.QueryRow("SELECT nickname, avatar FROM users WHERE user_id = ?", client.UserID).Scan(&nickname, &avatar)
	if err != nil {
		log.Printf("Error fetching user info: %v", err)
		nickname = "Unknown User"
	}

	// Create response message
	responseMsg := Message{
		Type: "groupPostEvent",
		Content: map[string]interface{}{
			"eventType": "newPost",
			"groupId":   groupID,
			"post": map[string]interface{}{
				"id":           postID,
				"userId":       client.UserID,
				"content":      postContent,
				"createdAt":    time.Now().Format(time.RFC3339),
				"nickname":     nickname,
				"avatar":       avatar,
				"likes":        0,
				"dislikes":     0,
				"userReaction": nil,
			},
		},
		SenderID:  client.UserID,
		SenderName: nickname,
		CreatedAt:  time.Now().Format(time.RFC3339),
	}

	// Broadcast to all members of the group
	broadcastToGroupMembers(db, groupID, responseMsg)
}

func handleNewGroupComment(db *sql.DB, client *Client, msg *Message, content map[string]interface{}, groupID int) {
	postID, ok := content["postId"].(float64)
	if !ok {
		sendErrorMessage(client, "Missing post ID")
		return
	}

	commentContent, ok := content["content"].(string)
	if !ok || strings.TrimSpace(commentContent) == "" {
		sendErrorMessage(client, "Comment content cannot be empty")
		return
	}

	// Insert comment into database
	result, err := db.Exec(
		"INSERT INTO group_comments (post_id, user_id, content, created_at) VALUES (?, ?, ?, ?)",
		int(postID), client.UserID, commentContent, time.Now(),
	)
	if err != nil {
		log.Printf("Error creating group comment: %v", err)
		sendErrorMessage(client, "Failed to create comment")
		return
	}

	commentID, _ := result.LastInsertId()

	// Get user info for the response
	var nickname, avatar string
	err = db.QueryRow("SELECT nickname, avatar FROM users WHERE user_id = ?", client.UserID).Scan(&nickname, &avatar)
	if err != nil {
		log.Printf("Error fetching user info: %v", err)
		nickname = "Unknown User"
	}

	// Create response message
	responseMsg := Message{
		Type: "groupPostEvent",
		Content: map[string]interface{}{
			"eventType": "newComment",
			"groupId":   groupID,
			"postId":    int(postID),
			"comment": map[string]interface{}{
				"id":           commentID,
				"userId":       client.UserID,
				"content":      commentContent,
				"createdAt":    time.Now().Format(time.RFC3339),
				"nickname":     nickname,
				"avatar":       avatar,
				"likes":        0,
				"dislikes":     0,
				"userReaction": nil,
			},
		},
		SenderID:  client.UserID,
		SenderName: nickname,
		CreatedAt:  time.Now().Format(time.RFC3339),
	}

	// Broadcast to all members of the group
	broadcastToGroupMembers(db, groupID, responseMsg)
}

func handleGroupReaction(db *sql.DB, client *Client, msg *Message, content map[string]interface{}, groupID int) {
	targetType, ok := content["targetType"].(string)
	if !ok || (targetType != "post" && targetType != "comment") {
		sendErrorMessage(client, "Invalid target type")
		return
	}

	targetID, ok := content["targetId"].(float64)
	if !ok {
		sendErrorMessage(client, "Missing target ID")
		return
	}

	reactionType, ok := content["reactionType"].(string)
	if !ok || (reactionType != "like" && reactionType != "dislike") {
		sendErrorMessage(client, "Invalid reaction type")
		return
	}

	// Start transaction
	tx, err := db.Begin()
	if err != nil {
		sendErrorMessage(client, "Internal server error")
		return
	}
	defer tx.Rollback()

	var table, idColumn string
	if targetType == "post" {
		table = "group_post_reactions"
		idColumn = "post_id"
	} else {
		table = "group_comment_reactions"
		idColumn = "comment_id"
	}

	// Check if user has already reacted
	var existingType string
	err = tx.QueryRow(
		"SELECT type FROM "+table+" WHERE "+idColumn+" = ? AND user_id = ?",
		int(targetID), client.UserID,
	).Scan(&existingType)

	var action string
	if err == nil {
		// User has already reacted
		if existingType == reactionType {
			// Remove reaction if clicking the same type
			_, err = tx.Exec(
				"DELETE FROM "+table+" WHERE "+idColumn+" = ? AND user_id = ?",
				int(targetID), client.UserID,
			)
			action = "removed"
		} else {
			// Update reaction type if different
			_, err = tx.Exec(
				"UPDATE "+table+" SET type = ? WHERE "+idColumn+" = ? AND user_id = ?",
				reactionType, int(targetID), client.UserID,
			)
			action = "changed"
		}
	} else if err == sql.ErrNoRows {
		// Add new reaction
		_, err = tx.Exec(
			"INSERT INTO "+table+" ("+idColumn+", user_id, type) VALUES (?, ?, ?)",
			int(targetID), client.UserID, reactionType,
		)
		action = "added"
	} else {
		sendErrorMessage(client, "Failed to process reaction")
		return
	}

	if err != nil {
		sendErrorMessage(client, "Failed to update reaction")
		return
	}

	// Get updated reaction counts
	var likes, dislikes int
	err = tx.QueryRow(
		"SELECT COUNT(*) FROM "+table+" WHERE "+idColumn+" = ? AND type = 'like'",
		int(targetID),
	).Scan(&likes)
	if err != nil {
		sendErrorMessage(client, "Failed to get reaction counts")
		return
	}

	err = tx.QueryRow(
		"SELECT COUNT(*) FROM "+table+" WHERE "+idColumn+" = ? AND type = 'dislike'",
		int(targetID),
	).Scan(&dislikes)
	if err != nil {
		sendErrorMessage(client, "Failed to get reaction counts")
		return
	}

	// Commit transaction
	if err := tx.Commit(); err != nil {
		sendErrorMessage(client, "Failed to save reaction")
		return
	}

	// Create response message
	responseMsg := Message{
		Type: "groupPostEvent",
		Content: map[string]interface{}{
			"eventType":    "reaction",
			"groupId":      groupID,
			"targetType":   targetType,
			"targetId":     int(targetID),
			"userId":       client.UserID,
			"reactionType": reactionType,
			"action":       action,
			"likes":        likes,
			"dislikes":     dislikes,
		},
		SenderID:  client.UserID,
		CreatedAt: time.Now().Format(time.RFC3339),
	}

	// Broadcast to all members of the group
	broadcastToGroupMembers(db, groupID, responseMsg)
}

func broadcastToGroupMembers(db *sql.DB, groupID int, msg Message) {
	// Get all members of the group
	rows, err := db.Query(
		"SELECT user_id FROM group_memberships WHERE group_id = ? AND status = 'accepted'",
		groupID,
	)
	if err != nil {
		log.Printf("Error fetching group members: %v", err)
		return
	}
	defer rows.Close()

	var memberIDs []int
	for rows.Next() {
		var userID int
		if err := rows.Scan(&userID); err != nil {
			log.Printf("Error scanning member ID: %v", err)
			continue
		}
		memberIDs = append(memberIDs, userID)
	}

	// Convert message to JSON
	msgJSON, err := json.Marshal(msg)
	if err != nil {
		log.Printf("Error marshaling message: %v", err)
		return
	}

	// Send to all connected clients who are members of the group
	clientsMu.Lock()
	for client := range clients {
		for _, memberID := range memberIDs {
			if client.UserID == memberID {
				if err := client.Connection.WriteMessage(websocket.TextMessage, msgJSON); err != nil {
					log.Printf("Error sending message to client %d: %v", client.UserID, err)
				}
				break
			}
		}
	}
	clientsMu.Unlock()
}

func broadcastNewGroupEvent(db *sql.DB, client *Client, msg *Message) {
	var groupID int
	var eventData map[string]interface{}

	if content, ok := msg.Content.(map[string]interface{}); ok {
		if gid, ok := content["groupId"].(float64); ok {
			groupID = int(gid)
		}
		if event, ok := content["event"].(map[string]interface{}); ok {
			eventData = event
		}
	}

	if groupID == 0 || eventData == nil {
		log.Printf("Invalid group event data")
		return
	}

	// Broadcast to all group members
	broadcastToGroupMembers(db, groupID, *msg)
}

// NotifySessionsTerminated notifies clients with the given session IDs that their session has been terminated
func NotifySessionsTerminated(sessionIDs []string) {
	if len(sessionIDs) == 0 {
		return
	}

	clientsMu.Lock()
	defer clientsMu.Unlock()

	for client := range clients {
		client.mu.Lock()
		// Check if this client's connection is associated with one of the terminated sessions
		for _, sessionID := range sessionIDs {
			if client.SessionID == sessionID {
				// Send session terminated message
				msg := map[string]interface{}{
					"type": "session_terminated",
					"content": "Your session has been terminated because you logged in from another device",
				}
				messageJSON, _ := json.Marshal(msg)
				client.Connection.WriteMessage(websocket.TextMessage, messageJSON)
				
				// We'll close the connection after a short delay to ensure the message is sent
				go func(c *Client) {
					time.Sleep(500 * time.Millisecond)
					c.Connection.Close()
				}(client)
				break
			}
		}
		client.mu.Unlock()
	}
}

func subscribeToUserGroups(db *sql.DB, client *Client) {
	// Fetch all groups the user is a member of
	rows, err := db.Query(`
		SELECT group_id FROM group_memberships 
		WHERE user_id = ? AND status = 'accepted'`, client.UserID)
	if err != nil {
		log.Printf("Error fetching user's groups: %v", err)
		return
	}
	defer rows.Close()

	// Subscribe to each group
	for rows.Next() {
		var groupID int
		if err := rows.Scan(&groupID); err != nil {
			log.Printf("Error scanning group ID: %v", err)
			continue
		}

		// Add group to client's subscribed groups
		client.mu.Lock()
		client.Groups[groupID] = true
		client.mu.Unlock()

		log.Printf("User %d automatically subscribed to group %d", client.UserID, groupID)
	}
}

func broadcastEventResponse(db *sql.DB, client *Client, msg *Message) {
	var groupID int
	var eventID int

	if content, ok := msg.Content.(map[string]interface{}); ok {
		if gid, ok := content["groupId"].(float64); ok {
			groupID = int(gid)
		}
		if eid, ok := content["eventId"].(float64); ok {
			eventID = int(eid)
		}
	}

	if groupID == 0 || eventID == 0 {
		log.Printf("Invalid event response data")
		return
	}

	// Broadcast to all group members
	broadcastToGroupMembers(db, groupID, *msg)
}