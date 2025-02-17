package forum

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"strconv"
	"strings"
)

type FollowRequest struct {
	ID               int    `json:"id"`
	FollowerID       int    `json:"follower_id"`
	FollowedID       int    `json:"followed_id"`
	Status           string `json:"status"`
	FollowerNickname string `json:"follower_nickname"`
	FollowerAvatar   string `json:"follower_avatar"`
}

type UserFollowInfo struct {
	ID        int    `json:"id"`
	Username  string `json:"username"`
	FirstName string `json:"first_name"`
	LastName  string `json:"last_name"`
	Avatar    string `json:"avatar"`
}

// ErrorResponse represents a JSON error response
type ErrorResponse struct {
	Error string `json:"error"`
}

// sendJSONError sends an error response in JSON format
func sendJSONError(w http.ResponseWriter, message string, status int) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(ErrorResponse{Error: message})
}

func GetUserID(r *http.Request, db *sql.DB) (int, error) {
	cookie, err := r.Cookie("session_id")
	if err != nil {
		log.Printf("No session cookie found: %v", err)
		return 0, err
	}

	var userID int
	err = db.QueryRow("SELECT user_id FROM sessions WHERE session_id = ? AND expires_at > CURRENT_TIMESTAMP",
		cookie.Value).Scan(&userID)
	if err != nil {
		if err == sql.ErrNoRows {
			log.Printf("No valid session found for token: %s", cookie.Value)
		} else {
			log.Printf("Error querying session: %v", err)
		}
		return 0, err
	}

	return userID, nil
}

func HandleFollow(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	if r.Method != http.MethodPost {
		sendJSONError(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var req struct {
		TargetUserId string `json:"targetUserId"`
	}

	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		log.Printf("Error decoding request body: %v", err)
		sendJSONError(w, err.Error(), http.StatusBadRequest)
		return
	}

	targetUserId, err := strconv.Atoi(req.TargetUserId)
	if err != nil {
		log.Printf("Invalid target user ID: %v", err)
		sendJSONError(w, "Invalid target user ID", http.StatusBadRequest)
		return
	}

	userId, err := GetUserID(r, db)
	if err != nil {
		log.Printf("Error getting user ID: %v", err)
		sendJSONError(w, err.Error(), http.StatusUnauthorized)
		return
	}

	if userId == targetUserId {
		log.Printf("User %d attempted to follow themselves", userId)
		sendJSONError(w, "Cannot follow yourself", http.StatusBadRequest)
		return
	}

	// Check if target user exists and get their profile visibility
	var profileVisibility string
	err = db.QueryRow("SELECT profile_visibility FROM users WHERE user_id = ?", targetUserId).Scan(&profileVisibility)
	if err != nil {
		if err == sql.ErrNoRows {
			log.Printf("Target user %d not found", targetUserId)
			sendJSONError(w, "Target user not found", http.StatusNotFound)
		} else {
			log.Printf("Error checking target user: %v", err)
			sendJSONError(w, err.Error(), http.StatusInternalServerError)
		}
		return
	}
	log.Printf("Target user %d profile visibility: %s", targetUserId, profileVisibility)

	// Determine follow status based on profile visibility
	status := "accepted"
	if profileVisibility == "private" {
		status = "pending"
		log.Printf("Setting follow status to pending for private profile")
	}

	// Check if already following
	var exists bool
	var existingStatus string
	err = db.QueryRow("SELECT EXISTS(SELECT 1 FROM followers WHERE follower_id = ? AND followed_id = ?), COALESCE((SELECT status FROM followers WHERE follower_id = ? AND followed_id = ?), '') as status",
		userId, targetUserId, userId, targetUserId).Scan(&exists, &existingStatus)
	if err != nil {
		log.Printf("Error checking existing follow: %v", err)
		sendJSONError(w, err.Error(), http.StatusInternalServerError)
		return
	}

	if exists {
		log.Printf("Already following or requested. Current status: %s", existingStatus)
		sendJSONError(w, "Already following or requested", http.StatusBadRequest)
		return
	}

	// Insert into followers table with appropriate status
	result, err := db.Exec("INSERT INTO followers (follower_id, followed_id, status) VALUES (?, ?, ?)",
		userId, targetUserId, status)
	if err != nil {
		log.Printf("Error inserting follow record: %v", err)
		sendJSONError(w, err.Error(), http.StatusInternalServerError)
		return
	}

	rowsAffected, _ := result.RowsAffected()
	log.Printf("Follow record inserted. Status: %s, Rows affected: %d", status, rowsAffected)

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"status":  status,
	})
}

func GetFollowStatus(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	if r.Method != http.MethodGet {
		sendJSONError(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	// Support both targetUserId and followed_id for backward compatibility
	targetUserIdStr := r.URL.Query().Get("targetUserId")
	if targetUserIdStr == "" {
		targetUserIdStr = r.URL.Query().Get("followed_id")
	}

	targetUserId, err := strconv.Atoi(targetUserIdStr)
	if err != nil {
		log.Printf("Invalid user ID: %v", err)
		sendJSONError(w, "Invalid user ID", http.StatusBadRequest)
		return
	}

	currentUserId, err := GetUserID(r, db)
	if err != nil {
		log.Printf("Error getting current user ID: %v", err)
		sendJSONError(w, err.Error(), http.StatusUnauthorized)
		return
	}

	if currentUserId == targetUserId {
		log.Printf("User %d attempted to check follow status for themselves", currentUserId)
		sendJSONError(w, "Cannot check follow status for yourself", http.StatusBadRequest)
		return
	}

	var status string
	err = db.QueryRow("SELECT status FROM followers WHERE follower_id = ? AND followed_id = ?",
		currentUserId, targetUserId).Scan(&status)
	if err != nil {
		if err == sql.ErrNoRows {
			status = "none"
		} else {
			log.Printf("Error querying follow status: %v", err)
			sendJSONError(w, err.Error(), http.StatusInternalServerError)
			return
		}
	}

	log.Printf("Follow status for user %d -> %d: %s", currentUserId, targetUserId, status)
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"status":  status,
	})
}

func GetFollowing(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	if r.Method != http.MethodGet {
		sendJSONError(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	// Get user ID from query parameters
	userIDStr := r.URL.Query().Get("userId")
	userID, err := strconv.Atoi(userIDStr)
	if err != nil {
		sendJSONError(w, "Invalid user ID", http.StatusBadRequest)
		return
	}

	// Check if followers table exists, create if not
	_, err = db.Exec(`
		CREATE TABLE IF NOT EXISTS followers (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			follower_id INTEGER NOT NULL,
			followed_id INTEGER NOT NULL,
			status TEXT NOT NULL,
			created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (follower_id) REFERENCES users(user_id),
			FOREIGN KEY (followed_id) REFERENCES users(user_id),
			UNIQUE(follower_id, followed_id)
		)
	`)
	if err != nil {
		sendJSONError(w, "Error creating followers table", http.StatusInternalServerError)
		return
	}

	query := `
		SELECT u.user_id, u.nickname, u.firstname, u.lastname, u.avatar
		FROM followers f
		JOIN users u ON f.followed_id = u.user_id
		WHERE f.follower_id = ? AND f.status = 'accepted'
		ORDER BY f.created_at DESC
	`
	fmt.Printf("Executing following query: %s with userID: %d\n", query, userID)

	rows, err := db.Query(query, userID)
	if err != nil {
		fmt.Printf("Error executing following query: %v\n", err)
		sendJSONError(w, err.Error(), http.StatusInternalServerError)
		return
	}
	defer rows.Close()

	following := []map[string]interface{}{} // Initialize as empty array
	for rows.Next() {
		var user struct {
			ID        int
			Username  string
			FirstName sql.NullString
			LastName  sql.NullString
			Avatar    sql.NullString
		}
		err := rows.Scan(&user.ID, &user.Username, &user.FirstName, &user.LastName, &user.Avatar)
		if err != nil {
			fmt.Printf("Error scanning following row: %v\n", err)
			sendJSONError(w, err.Error(), http.StatusInternalServerError)
			return
		}

		fmt.Printf("Found following: ID=%d, Username=%s\n", user.ID, user.Username)

		// Clean up avatar path to avoid double paths
		avatarPath := ""
		if user.Avatar.Valid && user.Avatar.String != "" {
			// Remove any leading /uploads/avatars if present
			avatarPath = strings.TrimPrefix(user.Avatar.String, "/uploads/avatars")
			// Ensure the path starts with /uploads/avatars
			avatarPath = "/uploads/avatars" + avatarPath
		}

		following = append(following, map[string]interface{}{
			"id":        user.ID,
			"username":  user.Username,
			"firstName": user.FirstName.String,
			"lastName":  user.LastName.String,
			"avatar":    avatarPath,
		})
	}

	fmt.Printf("Total following found: %d\n", len(following))

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"users":   following,
	})
}

func GetUserFollowers(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	if r.Method != http.MethodGet {
		sendJSONError(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	// Get user ID from query parameters
	userIDStr := r.URL.Query().Get("userId")
	userID, err := strconv.Atoi(userIDStr)
	if err != nil {
		sendJSONError(w, "Invalid user ID", http.StatusBadRequest)
		return
	}

	query := `
		SELECT u.user_id, u.nickname, u.firstname, u.lastname, u.avatar
		FROM followers f
		JOIN users u ON f.follower_id = u.user_id
		WHERE f.followed_id = ? AND f.status = 'accepted'
		ORDER BY f.created_at DESC
	`

	rows, err := db.Query(query, userID)
	if err != nil {
		fmt.Printf("Error executing followers query: %v\n", err)
		sendJSONError(w, err.Error(), http.StatusInternalServerError)
		return
	}
	defer rows.Close()

	followers := []map[string]interface{}{} // Initialize as empty array
	for rows.Next() {
		var user struct {
			ID        int
			Username  string
			FirstName sql.NullString
			LastName  sql.NullString
			Avatar    sql.NullString
		}
		err := rows.Scan(&user.ID, &user.Username, &user.FirstName, &user.LastName, &user.Avatar)
		if err != nil {
			fmt.Printf("Error scanning follower row: %v\n", err)
			sendJSONError(w, err.Error(), http.StatusInternalServerError)
			return
		}

		fmt.Printf("Found follower: ID=%d, Username=%s\n", user.ID, user.Username)

		// Clean up avatar path to avoid double paths
		avatarPath := ""
		if user.Avatar.Valid && user.Avatar.String != "" {
			// Remove any leading /uploads/avatars if present
			avatarPath = strings.TrimPrefix(user.Avatar.String, "/uploads/avatars")
			// Ensure the path starts with /uploads/avatars
			avatarPath = "/uploads/avatars" + avatarPath
		}

		followers = append(followers, map[string]interface{}{
			"id":        user.ID,
			"username":  user.Username,
			"firstName": user.FirstName.String,
			"lastName":  user.LastName.String,
			"avatar":    avatarPath,
		})
	}

	fmt.Printf("Total followers found: %d\n", len(followers))

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"users":   followers,
	})
}

// GetFollowRequests returns all pending follow requests for the current user
func GetFollowRequests(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	if r.Method != http.MethodGet {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Method not allowed",
		})
		return
	}

	userId, err := GetUserID(r, db)
	if err != nil {
		log.Printf("Error getting user ID: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   err.Error(),
		})
		return
	}
	log.Printf("Fetching follow requests for user ID: %d", userId)

	// First check if there are any pending requests
	var pendingCount int
	err = db.QueryRow("SELECT COUNT(*) FROM followers WHERE followed_id = ? AND status = 'pending'", userId).Scan(&pendingCount)
	if err != nil {
		log.Printf("Error counting pending requests: %v", err)
	} else {
		log.Printf("Found %d pending requests in followers table", pendingCount)
	}

	// Check all requests for this user
	rows, err := db.Query("SELECT follower_id, status FROM followers WHERE followed_id = ?", userId)
	if err != nil {
		log.Printf("Error checking all requests: %v", err)
	} else {
		defer rows.Close()
		for rows.Next() {
			var followerId int
			var status string
			if err := rows.Scan(&followerId, &status); err != nil {
				log.Printf("Error scanning row: %v", err)
				continue
			}
			log.Printf("Found follow record: follower_id=%d, status=%s", followerId, status)
		}
	}

	// Query to get all pending follow requests from followers table
	query := `
        SELECT 
            f.id,
            f.follower_id,
            u.nickname,
            u.avatar,
            u.username,
            u.first_name,
            u.last_name,
            f.status,
            f.created_at
        FROM followers f
        JOIN users u ON f.follower_id = u.user_id
        WHERE f.followed_id = ? AND f.status = 'pending'
        ORDER BY f.created_at DESC
    `
	log.Printf("Executing query: %s with userId: %d", query, userId)
	
	rows, err = db.Query(query, userId)
	if err != nil {
		log.Printf("Error querying follow requests: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to fetch follow requests",
		})
		return
	}
	defer rows.Close()

	var requests []map[string]interface{}
	for rows.Next() {
		var request struct {
			ID        int
			FollowerID int
			Nickname  string
			Avatar   sql.NullString
			Username sql.NullString
			FirstName sql.NullString
			LastName  sql.NullString
			Status    string
			CreatedAt string
		}

		err := rows.Scan(
			&request.ID,
			&request.FollowerID,
			&request.Nickname,
			&request.Avatar,
			&request.Username,
			&request.FirstName,
			&request.LastName,
			&request.Status,
			&request.CreatedAt,
		)
		if err != nil {
			log.Printf("Error scanning follow request: %v", err)
			continue
		}
		log.Printf("Found follow request from user: %s (ID: %d)", request.Nickname, request.FollowerID)

		// Clean up avatar path to avoid double paths
		avatarPath := ""
		if request.Avatar.Valid && request.Avatar.String != "" {
			// Remove any leading /uploads/avatars if present
			avatarPath = strings.TrimPrefix(request.Avatar.String, "/uploads/avatars")
			// Ensure the path starts with /uploads/avatars
			avatarPath = "/uploads/avatars" + avatarPath
		}

		requests = append(requests, map[string]interface{}{
			"id":           request.ID,
			"follower_id":  request.FollowerID,
			"nickname":     request.Nickname,
			"avatar":       avatarPath,
			"username":     request.Username.String,
			"first_name":   request.FirstName.String,
			"last_name":    request.LastName.String,
			"status":       request.Status,
			"created_at":   request.CreatedAt,
		})
	}

	if err = rows.Err(); err != nil {
		log.Printf("Error iterating follow requests: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error processing follow requests",
		})
		return
	}

	log.Printf("Returning %d follow requests", len(requests))
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success":  true,
		"requests": requests,
	})
}

func GetUnreadNotificationsCount(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	if r.Method != http.MethodGet {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Method not allowed",
		})
		return
	}

	userId, err := GetUserID(r, db)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   err.Error(),
		})
		return
	}

	var count int
	err = db.QueryRow(`
		SELECT COUNT(*) 
		FROM notifications 
		WHERE user_id = ? AND read = false AND type = 'follow_request'
	`, userId).Scan(&count)
	if err != nil {
		log.Printf("Error getting unread notification count: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to get notification count",
		})
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"count":   count,
	})
}

// HandleAcceptFollowRequest handles accepting a follow request
func HandleAcceptFollowRequest(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	if r.Method != http.MethodPost {
		sendJSONError(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	// Get the current user's ID
	userId, err := GetUserID(r, db)
	if err != nil {
		sendJSONError(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	// Parse request body
	var requestData struct {
		RequestID int `json:"requestId"`
	}
	if err := json.NewDecoder(r.Body).Decode(&requestData); err != nil {
		sendJSONError(w, "Invalid request data", http.StatusBadRequest)
		return
	}

	// Update the follow request status to accepted
	result, err := db.Exec(`
		UPDATE followers 
		SET status = 'accepted' 
		WHERE id = ? AND followed_id = ? AND status = 'pending'
	`, requestData.RequestID, userId)
	if err != nil {
		log.Printf("Error accepting follow request: %v", err)
		sendJSONError(w, "Failed to accept follow request", http.StatusInternalServerError)
		return
	}

	rowsAffected, err := result.RowsAffected()
	if err != nil {
		log.Printf("Error getting rows affected: %v", err)
		sendJSONError(w, "Failed to accept follow request", http.StatusInternalServerError)
		return
	}

	if rowsAffected == 0 {
		sendJSONError(w, "Follow request not found or already processed", http.StatusNotFound)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
	})
}

// HandleRejectFollowRequest handles rejecting a follow request
func HandleRejectFollowRequest(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	if r.Method != http.MethodPost {
		sendJSONError(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	// Get the current user's ID
	userId, err := GetUserID(r, db)
	if err != nil {
		sendJSONError(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	// Parse request body
	var requestData struct {
		RequestID int `json:"requestId"`
	}
	if err := json.NewDecoder(r.Body).Decode(&requestData); err != nil {
		sendJSONError(w, "Invalid request data", http.StatusBadRequest)
		return
	}

	// Delete the follow request
	result, err := db.Exec(`
		DELETE FROM followers 
		WHERE id = ? AND followed_id = ? AND status = 'pending'
	`, requestData.RequestID, userId)
	if err != nil {
		log.Printf("Error rejecting follow request: %v", err)
		sendJSONError(w, "Failed to reject follow request", http.StatusInternalServerError)
		return
	}

	rowsAffected, err := result.RowsAffected()
	if err != nil {
		log.Printf("Error getting rows affected: %v", err)
		sendJSONError(w, "Failed to reject follow request", http.StatusInternalServerError)
		return
	}

	if rowsAffected == 0 {
		sendJSONError(w, "Follow request not found or already processed", http.StatusNotFound)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
	})
}
