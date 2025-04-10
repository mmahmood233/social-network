package forum

import (
	"database/sql"
	"encoding/json"
	"log"
	"net/http"
	"strings"
	"time"
)

// JoinRequest represents a group join request
type JoinRequest struct {
	ID        int       `json:"id"`
	UserID    int       `json:"userId"`
	GroupID   int       `json:"groupId"`
	Status    string    `json:"status"`
	CreatedAt time.Time `json:"createdAt"`
	User      struct {
		Nickname string `json:"nickname"`
		Avatar   string `json:"avatar,omitempty"`
	} `json:"user"`
}

// GetGroupJoinRequests handles fetching join requests for a group
func GetGroupJoinRequests(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")

	// Get group ID from query params
	groupIDStr := r.URL.Query().Get("groupId")
	if groupIDStr == "" {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Group ID is required",
			"requests": []JoinRequest{},
		})
		return
	}

	// Get user session
	session, err := GetSession(r, db)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Unauthorized",
			"requests": []JoinRequest{},
		})
		return
	}

	// Check if user is group creator
	var creatorID int
	err = db.QueryRow("SELECT creator_id FROM groups WHERE group_id = ?", groupIDStr).Scan(&creatorID)
	if err != nil {
		log.Printf("Error checking group creator: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error checking group permissions",
			"requests": []JoinRequest{},
		})
		return
	}

	if creatorID != session.UserID {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Unauthorized",
			"requests": []JoinRequest{},
		})
		return
	}

	// Get join requests
	rows, err := db.Query(`
		SELECT 
			gjr.id,
			gjr.user_id,
			gjr.group_id,
			gjr.status,
			gjr.created_at,
			u.nickname,
			u.avatar
		FROM group_join_requests gjr
		JOIN users u ON gjr.user_id = u.user_id
		WHERE gjr.group_id = ? AND gjr.status = 'pending'
		ORDER BY gjr.created_at DESC
	`, groupIDStr)
	if err != nil {
		log.Printf("Error fetching join requests: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error fetching join requests",
			"requests": []JoinRequest{},
		})
		return
	}
	defer rows.Close()

	var requests []JoinRequest
	for rows.Next() {
		var req JoinRequest
		var avatar sql.NullString
		err := rows.Scan(
			&req.ID,
			&req.UserID,
			&req.GroupID,
			&req.Status,
			&req.CreatedAt,
			&req.User.Nickname,
			&avatar,
		)
		if err != nil {
			log.Printf("Error scanning join request: %v", err)
			continue
		}
		if avatar.Valid {
			req.User.Avatar = avatar.String
		}
		requests = append(requests, req)
	}

	if err = rows.Err(); err != nil {
		log.Printf("Error after scanning rows: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error processing join requests",
			"requests": []JoinRequest{},
		})
		return
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"requests": requests,
	})
}

// HandleJoinRequest handles accepting or rejecting a join request
func HandleJoinRequest(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	// Set response headers
	w.Header().Set("Content-Type", "application/json")

	// Get request ID and action from URL
	parts := strings.Split(r.URL.Path, "/")
	if len(parts) < 4 {
		http.Error(w, "Invalid URL", http.StatusBadRequest)
		return
	}
	requestID := parts[len(parts)-2]
	action := parts[len(parts)-1]

	if action != "accept" && action != "reject" {
		http.Error(w, "Invalid action", http.StatusBadRequest)
		return
	}

	// Get user session
	userID, err := GetUserSession(r, db)
	if err != nil {
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	// Start transaction
	tx, err := db.Begin()
	if err != nil {
		log.Printf("Error starting transaction: %v", err)
		http.Error(w, "Internal server error", http.StatusInternalServerError)
		return
	}
	defer tx.Rollback()

	// Get request details
	var groupID int
	var requestUserID int
	err = tx.QueryRow("SELECT group_id, user_id FROM group_join_requests WHERE id = ?", requestID).Scan(&groupID, &requestUserID)
	if err != nil {
		log.Printf("Error fetching request details: %v", err)
		http.Error(w, "Error fetching request details", http.StatusInternalServerError)
		return
	}

	// Check if user is group creator
	var creatorID int
	err = tx.QueryRow("SELECT creator_id FROM groups WHERE id = ?", groupID).Scan(&creatorID)
	if err != nil {
		log.Printf("Error checking group creator: %v", err)
		http.Error(w, "Error checking group permissions", http.StatusInternalServerError)
		return
	}

	if creatorID != userID {
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	// Update request status
	_, err = tx.Exec("UPDATE group_join_requests SET status = ? WHERE id = ?", action, requestID)
	if err != nil {
		log.Printf("Error updating request status: %v", err)
		http.Error(w, "Error updating request", http.StatusInternalServerError)
		return
	}

	// If accepted, add user to group
	if action == "accept" {
		_, err = tx.Exec("INSERT INTO group_members (group_id, user_id) VALUES (?, ?)", groupID, requestUserID)
		if err != nil {
			log.Printf("Error adding user to group: %v", err)
			http.Error(w, "Error adding user to group", http.StatusInternalServerError)
			return
		}

		// Update group member count
		_, err = tx.Exec("UPDATE groups SET members = members + 1 WHERE id = ?", groupID)
		if err != nil {
			log.Printf("Error updating group member count: %v", err)
			http.Error(w, "Error updating group", http.StatusInternalServerError)
			return
		}
	}

	// Commit transaction
	err = tx.Commit()
	if err != nil {
		log.Printf("Error committing transaction: %v", err)
		http.Error(w, "Error completing request", http.StatusInternalServerError)
		return
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"message": "Request handled successfully",
	})
}

// CreateJoinRequest handles creating a new join request
func CreateJoinRequest(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	// Set response headers
	w.Header().Set("Content-Type", "application/json")

	// Get group ID from URL
	parts := strings.Split(r.URL.Path, "/")
	if len(parts) < 4 {
		http.Error(w, "Invalid URL", http.StatusBadRequest)
		return
	}
	groupID := parts[len(parts)-2]

	// Get user session
	userID, err := GetUserSession(r, db)
	if err != nil {
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	// Check if user is already a member
	var exists bool
	err = db.QueryRow("SELECT EXISTS(SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?)", groupID, userID).Scan(&exists)
	if err != nil {
		log.Printf("Error checking membership: %v", err)
		http.Error(w, "Error checking membership", http.StatusInternalServerError)
		return
	}

	if exists {
		http.Error(w, "Already a member", http.StatusBadRequest)
		return
	}

	// Check if there's already a pending request
	err = db.QueryRow("SELECT EXISTS(SELECT 1 FROM group_join_requests WHERE group_id = ? AND user_id = ? AND status = 'pending')", groupID, userID).Scan(&exists)
	if err != nil {
		log.Printf("Error checking existing request: %v", err)
		http.Error(w, "Error checking request", http.StatusInternalServerError)
		return
	}

	if exists {
		http.Error(w, "Request already pending", http.StatusBadRequest)
		return
	}

	// Create join request
	_, err = db.Exec("INSERT INTO group_join_requests (group_id, user_id, status) VALUES (?, ?, 'pending')", groupID, userID)
	if err != nil {
		log.Printf("Error creating join request: %v", err)
		http.Error(w, "Error creating request", http.StatusInternalServerError)
		return
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"message": "Join request sent successfully",
	})
}

func AcceptJoinRequest(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")

	var requestData struct {
		RequestID int `json:"requestId"`
		GroupID   int `json:"groupId"`
	}

	if err := json.NewDecoder(r.Body).Decode(&requestData); err != nil {
		log.Printf("Error decoding request data: %v", err)
		http.Error(w, "Invalid request format", http.StatusBadRequest)
		return
	}

	// Get user session
	session, err := GetSession(r, db)
	if err != nil {
		log.Printf("Session validation error: %v", err)
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	// Check if the user is the creator of the group
	var isCreator bool
	err = db.QueryRow(`
		SELECT EXISTS(
			SELECT 1 FROM groups 
			WHERE group_id = ? AND creator_id = ?
		)
	`, requestData.GroupID, session.UserID).Scan(&isCreator)
	if err != nil {
		log.Printf("Error checking if user is creator: %v", err)
		http.Error(w, "Error processing request", http.StatusInternalServerError)
		return
	}

	if !isCreator {
		http.Error(w, "Only the group creator can accept join requests", http.StatusForbidden)
		return
	}

	// Get the user ID from the request
	var userID int
	err = db.QueryRow(`
		SELECT user_id FROM group_join_requests 
		WHERE id = ? AND group_id = ? AND status = 'pending'
	`, requestData.RequestID, requestData.GroupID).Scan(&userID)
	if err != nil {
		if err == sql.ErrNoRows {
			http.Error(w, "Join request not found or already processed", http.StatusNotFound)
		} else {
			log.Printf("Error getting user ID from request: %v", err)
			http.Error(w, "Error processing request", http.StatusInternalServerError)
		}
		return
	}

	// Start a transaction
	tx, err := db.Begin()
	if err != nil {
		log.Printf("Error starting transaction: %v", err)
		http.Error(w, "Error processing request", http.StatusInternalServerError)
		return
	}
	defer tx.Rollback()

	// Update request status
	_, err = tx.Exec("UPDATE group_join_requests SET status = 'accepted' WHERE id = ?", requestData.RequestID)
	if err != nil {
		log.Printf("Error updating request status: %v", err)
		http.Error(w, "Error processing request", http.StatusInternalServerError)
		return
	}

	// Check if the user is already a member
	var isMember bool
	err = tx.QueryRow(`
		SELECT EXISTS(
			SELECT 1 FROM group_memberships 
			WHERE group_id = ? AND user_id = ? AND status = 'accepted'
		)
	`, requestData.GroupID, userID).Scan(&isMember)
	if err != nil {
		log.Printf("Error checking membership: %v", err)
		http.Error(w, "Error processing request", http.StatusInternalServerError)
		return
	}

	if !isMember {
		// Add the user to the group
		_, err = tx.Exec(`
			INSERT INTO group_memberships (group_id, user_id, status)
			VALUES (?, ?, 'accepted')
		`, requestData.GroupID, userID)
		if err != nil {
			log.Printf("Error adding user to group: %v", err)
			http.Error(w, "Error processing request", http.StatusInternalServerError)
			return
		}

		// Update the member count
		_, err = tx.Exec("UPDATE groups SET members = members + 1 WHERE group_id = ?", requestData.GroupID)
		if err != nil {
			log.Printf("Error updating member count: %v", err)
			http.Error(w, "Error processing request", http.StatusInternalServerError)
			return
		}
	}

	// Commit transaction
	if err := tx.Commit(); err != nil {
		log.Printf("Error committing transaction: %v", err)
		http.Error(w, "Error processing request", http.StatusInternalServerError)
		return
	}

	// Get group and user information for notifications
	var groupData struct {
		Title      string
		MemberCount int
	}
	
	var userData struct {
		Nickname string
		Avatar   string
	}
	
	err = db.QueryRow("SELECT title, members FROM groups WHERE group_id = ?", requestData.GroupID).Scan(&groupData.Title, &groupData.MemberCount)
	if err != nil {
		log.Printf("Error getting group information: %v", err)
	}
	
	err = db.QueryRow("SELECT nickname, avatar FROM users WHERE user_id = ?", userID).Scan(&userData.Nickname, &userData.Avatar)
	if err != nil {
		log.Printf("Error getting user information: %v", err)
	}

	// Create notification for the user who requested to join
	createNotification(db, userID, "Your request to join "+groupData.Title+" has been accepted", "group_join_accepted", requestData.GroupID)

	// Send WebSocket notification to the user who requested to join
	joinRequestAcceptedMsg := Message{
		Type: "joinRequestAccepted",
		Content: map[string]interface{}{
			"userId":      userID,
			"groupId":     requestData.GroupID,
			"groupTitle":  groupData.Title,
			"memberCount": groupData.MemberCount,
			"message":     "Your request to join " + groupData.Title + " has been accepted",
			"timestamp":   time.Now().Format(time.RFC3339),
		},
	}
	
	// Send to the specific user who requested to join
	clientsMu.Lock()
	for client := range clients {
		if client.UserID == userID {
			// Add the group to the user's subscribed groups
			client.Groups[requestData.GroupID] = true
			
			err := client.Connection.WriteJSON(joinRequestAcceptedMsg)
			if err != nil {
				log.Printf("Error sending join request accepted notification: %v", err)
			}
			break
		}
	}
	clientsMu.Unlock()
	
	// Send WebSocket notification to all group members about the new member
	memberJoinedMsg := Message{
		Type: "memberJoined",
		Content: map[string]interface{}{
			"userId":      userID,
			"userNickname": userData.Nickname,
			"userAvatar":  userData.Avatar,
			"groupId":     requestData.GroupID,
			"groupTitle":  groupData.Title,
			"memberCount": groupData.MemberCount,
			"message":     userData.Nickname + " has joined the group " + groupData.Title,
			"timestamp":   time.Now().Format(time.RFC3339),
		},
	}
	
	// Broadcast to all group members using the new helper function
	BroadcastToGroup(int64(requestData.GroupID), memberJoinedMsg)

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"message": "Join request accepted successfully",
	})
}

// Helper function to create a notification in the database
func createNotification(db *sql.DB, userID int, message string, notificationType string, relatedID int) {
	_, err := db.Exec(`
		INSERT INTO notifications (user_id, content, type, related_id, created_at, is_read)
		VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP, 0)
	`, userID, message, notificationType, relatedID)
	if err != nil {
		log.Printf("Error creating notification: %v", err)
	}
}

// RejectJoinRequest handles rejecting a join request
func RejectJoinRequest(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")

	// Parse request body
	var data struct {
		RequestID int `json:"requestId"`
		GroupID   int `json:"groupId"`
	}
	if err := json.NewDecoder(r.Body).Decode(&data); err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Invalid request data",
		})
		return
	}

	// Get user session
	session, err := GetSession(r, db)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

	// Get request details
	var groupID int
	err = db.QueryRow("SELECT group_id FROM group_join_requests WHERE id = ?", data.RequestID).Scan(&groupID)
	if err != nil {
		log.Printf("Error getting request details: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error getting request details",
		})
		return
	}

	// Check if user is group creator
	var creatorID int
	err = db.QueryRow("SELECT creator_id FROM groups WHERE group_id = ?", groupID).Scan(&creatorID)
	if err != nil {
		log.Printf("Error checking group creator: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error checking group permissions",
		})
		return
	}

	if creatorID != session.UserID {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

	// Update request status
	_, err = db.Exec("UPDATE group_join_requests SET status = 'rejected' WHERE id = ?", data.RequestID)
	if err != nil {
		log.Printf("Error rejecting request: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error rejecting request",
		})
		return
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"message": "Join request rejected",
	})
}
