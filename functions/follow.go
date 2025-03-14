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
	// Set CORS headers
	w.Header().Set("Access-Control-Allow-Origin", "http://localhost:3000")
	w.Header().Set("Access-Control-Allow-Credentials", "true")
	w.Header().Set("Access-Control-Allow-Methods", "POST, OPTIONS")
	w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
	
	if r.Method == "OPTIONS" {
		w.WriteHeader(http.StatusOK)
		return
	}

	if r.Method != http.MethodPost {
		sendJSONError(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	// Parse request body
	var req struct {
		TargetUserId interface{} `json:"targetUserId"`
		ToUsername   string      `json:"toUsername"`
	}

	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		log.Printf("Error decoding request body: %v", err)
		sendJSONError(w, err.Error(), http.StatusBadRequest)
		return
	}

	// Get the target user ID either directly or by username
	var targetUserId int
	var err error

	if req.TargetUserId != nil {
		// Handle different types for targetUserId
		switch v := req.TargetUserId.(type) {
		case float64:
			targetUserId = int(v)
		case string:
			targetUserId, err = strconv.Atoi(v)
			if err != nil {
				log.Printf("Invalid target user ID: %v", err)
				sendJSONError(w, "Invalid target user ID", http.StatusBadRequest)
				return
			}
		case int:
			targetUserId = v
		default:
			log.Printf("Unsupported targetUserId type: %T", req.TargetUserId)
			sendJSONError(w, "Invalid target user ID format", http.StatusBadRequest)
			return
		}
	} else if req.ToUsername != "" {
		// Look up user ID by username
		err = db.QueryRow("SELECT user_id FROM users WHERE username = ?", req.ToUsername).Scan(&targetUserId)
		if err != nil {
			if err == sql.ErrNoRows {
				log.Printf("Target user with username %s not found", req.ToUsername)
				sendJSONError(w, "Target user not found", http.StatusNotFound)
			} else {
				log.Printf("Error looking up user by username: %v", err)
				sendJSONError(w, err.Error(), http.StatusInternalServerError)
			}
			return
		}
	} else {
		log.Printf("Neither targetUserId nor toUsername provided")
		sendJSONError(w, "Must provide either targetUserId or toUsername", http.StatusBadRequest)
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

	// Get nicknames for both users for the WebSocket notification
	var followerNickname, targetNickname string
	err = db.QueryRow("SELECT nickname FROM users WHERE user_id = ?", userId).Scan(&followerNickname)
	if err != nil {
		log.Printf("Error getting follower nickname: %v", err)
		// Continue anyway, as the follow was successful
	}

	err = db.QueryRow("SELECT nickname FROM users WHERE user_id = ?", targetUserId).Scan(&targetNickname)
	if err != nil {
		log.Printf("Error getting target nickname: %v", err)
		// Continue anyway, as the follow was successful
	}

	// Send WebSocket notification to both users
	BroadcastFollowEvent(db, userId, targetUserId, status)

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

	// Get the requesting user's ID from session
	requestingUserID, err := GetUserID(r, db)
	if err != nil {
		sendJSONError(w, "Not authenticated", http.StatusUnauthorized)
		return
	}

	// Check if the requesting user is viewing their own profile
	isOwnProfile := requestingUserID == userID

	// Get the target user's profile visibility and follow status
	var profileVisibility string
	var followStatus sql.NullString

	err = db.QueryRow(`
		SELECT u.profile_visibility, f.status
		FROM users u
		LEFT JOIN followers f ON f.follower_id = ? AND f.followed_id = ?
		WHERE u.user_id = ?
	`, requestingUserID, userID, userID).Scan(&profileVisibility, &followStatus)

	if err != nil {
		if err == sql.ErrNoRows {
			sendJSONError(w, "User not found", http.StatusNotFound)
			return
		}
		sendJSONError(w, err.Error(), http.StatusInternalServerError)
		return
	}

	// Check if the user can view the following list
	canView := isOwnProfile || 
		profileVisibility == "public" || 
		(profileVisibility == "almost-private" && followStatus.Valid && followStatus.String == "accepted") ||
		(profileVisibility == "private" && followStatus.Valid && followStatus.String == "accepted")

	if !canView {
		sendJSONError(w, "Not authorized to view following list", http.StatusForbidden)
		return
	}

	query := `
		SELECT u.user_id, u.nickname, u.firstname, u.lastname, u.avatar
		FROM followers f
		JOIN users u ON f.followed_id = u.user_id
		WHERE f.follower_id = ? AND f.status = 'accepted'
		ORDER BY f.created_at DESC
	`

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
			Nickname  string
			FirstName sql.NullString
			LastName  sql.NullString
			Avatar    sql.NullString
		}
		err := rows.Scan(&user.ID, &user.Nickname, &user.FirstName, &user.LastName, &user.Avatar)
		if err != nil {
			fmt.Printf("Error scanning following row: %v\n", err)
			sendJSONError(w, err.Error(), http.StatusInternalServerError)
			return
		}

		fmt.Printf("Found following: ID=%d, Username=%s\n", user.ID, user.Nickname)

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
			"nickname":  user.Nickname,
			"username":  user.Nickname,  // Add username field using nickname as the value
			"firstName": user.FirstName.String,
			"lastName":  user.LastName.String,
			"avatar":    avatarPath,
		})
	}

	// fmt.Printf("Total following found: %d\n", len(following))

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

	var userID int
	var err error

	// Get user ID from query parameters if provided
	userIDStr := r.URL.Query().Get("userId")
	if userIDStr != "" {
		userID, err = strconv.Atoi(userIDStr)
		if err != nil {
			sendJSONError(w, "Invalid user ID", http.StatusBadRequest)
			return
		}
	} else {
		// If no userId provided, get the logged-in user's ID
		userID, err = GetUserID(r, db)
		if err != nil {
			sendJSONError(w, "Not authenticated", http.StatusUnauthorized)
			return
		}
	}

	// Get the requesting user's ID from session
	requestingUserID, err := GetUserID(r, db)
	if err != nil {
		sendJSONError(w, "Not authenticated", http.StatusUnauthorized)
		return
	}

	// Check if the requesting user is viewing their own profile
	isOwnProfile := requestingUserID == userID

	// Get the target user's profile visibility and follow status
	var profileVisibility string
	var followStatus sql.NullString

	err = db.QueryRow(`
		SELECT u.profile_visibility, f.status
		FROM users u
		LEFT JOIN followers f ON f.follower_id = ? AND f.followed_id = ?
		WHERE u.user_id = ?
	`, requestingUserID, userID, userID).Scan(&profileVisibility, &followStatus)

	if err != nil {
		if err == sql.ErrNoRows {
			sendJSONError(w, "User not found", http.StatusNotFound)
			return
		}
		sendJSONError(w, err.Error(), http.StatusInternalServerError)
		return
	}

	// Check if the user can view the followers list
	canView := isOwnProfile || 
		profileVisibility == "public" || 
		(profileVisibility == "almost-private" && followStatus.Valid && followStatus.String == "accepted") ||
		(profileVisibility == "private" && followStatus.Valid && followStatus.String == "accepted")

	if !canView {
		sendJSONError(w, "Not authorized to view followers list", http.StatusForbidden)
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
			Nickname  string
			FirstName sql.NullString
			LastName  sql.NullString
			Avatar    sql.NullString
		}
		err := rows.Scan(&user.ID, &user.Nickname, &user.FirstName, &user.LastName, &user.Avatar)
		if err != nil {
			fmt.Printf("Error scanning follower row: %v\n", err)
			sendJSONError(w, err.Error(), http.StatusInternalServerError)
			return
		}

		// fmt.Printf("Found follower: ID=%d, Username=%s\n", user.ID, user.Username)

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
			"nickname":  user.Nickname,
			"username":  user.Nickname,  // Add username field using nickname as the value
			"firstName": user.FirstName.String,
			"lastName":  user.LastName.String,
			"avatar":    avatarPath,
		})
	}

	// fmt.Printf("Total followers found: %d\n", len(followers))

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"users":   followers,
	})
}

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
            u.firstname,
            u.lastname,
            f.status,
            f.created_at
        FROM followers f
        JOIN users u ON f.follower_id = u.user_id
        WHERE f.followed_id = ? AND f.status = 'pending'
        ORDER BY f.created_at DESC
    `
	// log.Printf("Executing query: %s with userId: %d", query, userId)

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
			ID         int
			FollowerID int
			Nickname   string
			Avatar     sql.NullString
			FirstName  sql.NullString
			LastName   sql.NullString
			Status     string
			CreatedAt  string
		}

		err := rows.Scan(
			&request.ID,
			&request.FollowerID,
			&request.Nickname,
			&request.Avatar,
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

		// Clean up avatar path
		avatarPath := ""
		if request.Avatar.Valid {
			avatarPath = request.Avatar.String
			log.Printf("Original avatar path: %s", avatarPath)
		}

		requests = append(requests, map[string]interface{}{
			"id":          request.ID,
			"follower_id": request.FollowerID,
			"nickname":    request.Nickname,
			"username":    request.Nickname,  // Add username field using nickname as the value
			"avatar":      avatarPath,
			"first_name":  request.FirstName.String,
			"last_name":   request.LastName.String,
			"status":      request.Status,
			"created_at":  request.CreatedAt,
		})
	}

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

	// Start a transaction
	tx, err := db.Begin()
	if err != nil {
		log.Printf("Error starting transaction: %v", err)
		sendJSONError(w, "Failed to accept follow request", http.StatusInternalServerError)
		return
	}
	defer tx.Rollback()

	// Get the follower ID from the request
	var followerID int
	err = tx.QueryRow(`
		SELECT follower_id 
		FROM followers 
		WHERE id = ? AND followed_id = ? AND status = 'pending'
	`, requestData.RequestID, userId).Scan(&followerID)
	if err != nil {
		if err == sql.ErrNoRows {
			sendJSONError(w, "Follow request not found or already processed", http.StatusNotFound)
			return
		}
		log.Printf("Error getting follower ID: %v", err)
		sendJSONError(w, "Failed to accept follow request", http.StatusInternalServerError)
		return
	}

	// Update the follow request status to accepted
	result, err := tx.Exec(`
		UPDATE followers 
		SET status = 'accepted' 
		WHERE id = ? AND status = 'pending'
	`, requestData.RequestID)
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

	// Create notification for the follower
	err = NotifyFollowAccepted(tx, followerID, userId)
	if err != nil {
		log.Printf("Error creating notification: %v", err)
		// Don't return error to user, as the follow request was successful
	}

	// Commit the transaction
	if err := tx.Commit(); err != nil {
		log.Printf("Error committing transaction: %v", err)
		sendJSONError(w, "Failed to accept follow request", http.StatusInternalServerError)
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

// HandleUnfollow handles unfollowing a user
func HandleUnfollow(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	// Enable CORS
	w.Header().Set("Access-Control-Allow-Origin", "http://localhost:3000")
	w.Header().Set("Access-Control-Allow-Credentials", "true")
	w.Header().Set("Access-Control-Allow-Methods", "POST, OPTIONS")
	w.Header().Set("Access-Control-Allow-Headers", "Content-Type")

	if r.Method == "OPTIONS" {
		w.WriteHeader(http.StatusOK)
		return
	}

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
		log.Printf("User %d attempted to unfollow themselves", userId)
		sendJSONError(w, "Cannot unfollow yourself", http.StatusBadRequest)
		return
	}

	// Check if target user exists
	var exists bool
	err = db.QueryRow("SELECT EXISTS(SELECT 1 FROM users WHERE user_id = ?)", targetUserId).Scan(&exists)
	if err != nil {
		log.Printf("Error checking target user: %v", err)
		sendJSONError(w, err.Error(), http.StatusInternalServerError)
		return
	}
	if !exists {
		log.Printf("Target user %d not found", targetUserId)
		sendJSONError(w, "Target user not found", http.StatusNotFound)
		return
	}

	// Check if following
	err = db.QueryRow("SELECT EXISTS(SELECT 1 FROM followers WHERE follower_id = ? AND followed_id = ?)",
		userId, targetUserId).Scan(&exists)
	if err != nil {
		log.Printf("Error checking follow status: %v", err)
		sendJSONError(w, err.Error(), http.StatusInternalServerError)
		return
	}

	if !exists {
		log.Printf("User %d is not following user %d", userId, targetUserId)
		sendJSONError(w, "Not following this user", http.StatusBadRequest)
		return
	}

	// Delete the follow relationship
	result, err := db.Exec(`
		DELETE FROM followers 
		WHERE follower_id = ? AND followed_id = ?`,
		userId, targetUserId)
	if err != nil {
		log.Printf("Error unfollowing user: %v", err)
		sendJSONError(w, "Failed to unfollow user", http.StatusInternalServerError)
		return
	}

	rowsAffected, err := result.RowsAffected()
	if err != nil {
		log.Printf("Error getting rows affected: %v", err)
		sendJSONError(w, "Failed to unfollow user", http.StatusInternalServerError)
		return
	}

	if rowsAffected == 0 {
		log.Printf("No follow relationship found between users %d and %d", userId, targetUserId)
		sendJSONError(w, "Not following this user", http.StatusBadRequest)
		return
	}

	log.Printf("Successfully unfollowed user %d", targetUserId)
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"message": "Successfully unfollowed user",
	})
}

func HandleFollowRequest(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Access-Control-Allow-Origin", "http://localhost:3000")
	w.Header().Set("Access-Control-Allow-Credentials", "true")
	w.Header().Set("Access-Control-Allow-Methods", "POST, OPTIONS")
	w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
	
	if r.Method == "OPTIONS" {
		w.WriteHeader(http.StatusOK)
		return
	}

	// Get follower ID from session
	session, err := GetSession(r, db)
	if err != nil {
		log.Printf("Error getting session: %v", err)
		sendJSONError(w, "Not authenticated", http.StatusUnauthorized)
		return
	}
	followerID := session.UserID

	// Get target user ID from request
	var data struct {
		TargetUserId interface{} `json:"targetUserId"`
		ToUsername   string      `json:"toUsername"`
	}

	if err := json.NewDecoder(r.Body).Decode(&data); err != nil {
		log.Printf("Error decoding follow request JSON: %v", err)
		sendJSONError(w, "Invalid request", http.StatusBadRequest)
		return
	}

	// Get the target user ID either directly or by username
	var followedID int

	if data.TargetUserId != nil {
		// Handle different types for targetUserId
		switch v := data.TargetUserId.(type) {
		case float64:
			followedID = int(v)
		case string:
			followedID, err = strconv.Atoi(v)
			if err != nil {
				log.Printf("Invalid target user ID: %v", err)
				sendJSONError(w, "Invalid target user ID", http.StatusBadRequest)
				return
			}
		case int:
			followedID = v
		default:
			log.Printf("Unsupported targetUserId type: %T", data.TargetUserId)
			sendJSONError(w, "Invalid target user ID format", http.StatusBadRequest)
			return
		}
	} else if data.ToUsername != "" {
		// Look up user ID by username
		err = db.QueryRow("SELECT user_id FROM users WHERE username = ?", data.ToUsername).Scan(&followedID)
		if err != nil {
			if err == sql.ErrNoRows {
				log.Printf("Target user with username %s not found", data.ToUsername)
				sendJSONError(w, "Target user not found", http.StatusNotFound)
			} else {
				log.Printf("Error looking up user by username: %v", err)
				sendJSONError(w, err.Error(), http.StatusInternalServerError)
			}
			return
		}
	} else {
		log.Printf("Neither targetUserId nor toUsername provided")
		sendJSONError(w, "Must provide either targetUserId or toUsername", http.StatusBadRequest)
		return
	}
	log.Printf("Processing follow request: FollowerID = %d, FollowedID = %d", followerID, followedID)

	// Check if the followed user exists and get their profile visibility
	var followedExists bool
	var profileVisibility string
	err = db.QueryRow("SELECT EXISTS(SELECT 1 FROM users WHERE user_id = ?), COALESCE(profile_visibility, 'public') FROM users WHERE user_id = ?",
		followedID, followedID).Scan(&followedExists, &profileVisibility)
	if err != nil {
		log.Printf("Error checking user and profile visibility: %v", err)
		sendJSONError(w, "Server error", http.StatusInternalServerError)
		return
	}
	if !followedExists {
		log.Printf("Followed user with ID %d not found", followedID)
		sendJSONError(w, "Target user not found", http.StatusNotFound)
		return
	}

	log.Printf("User %d profile visibility: %s", followedID, profileVisibility)

	// Check if already following
	var exists int
	err = db.QueryRow("SELECT COUNT(*) FROM followers WHERE follower_id = ? AND followed_id = ?",
		followerID, followedID).Scan(&exists)
	if err != nil {
		log.Printf("Error checking existing follow relationship: %v", err)
		sendJSONError(w, "Server error", http.StatusInternalServerError)
		return
	}
	if exists > 0 {
		sendJSONError(w, "Already following or pending", http.StatusConflict)
		return
	}

	// Set status based on profile visibility
	status := "pending"
	// Default to accepted if profile_visibility is empty or public
	if profileVisibility == "" || profileVisibility == "public" {
		status = "accepted"
		log.Printf("Setting follow status to accepted for public profile")
	} else {
		log.Printf("Setting follow status to pending for private profile")
	}

	// Create follow request/relationship
	_, err = db.Exec("INSERT INTO followers (follower_id, followed_id, status) VALUES (?, ?, ?)",
		followerID, followedID, status)
	if err != nil {
		log.Printf("Error creating follow request: %v", err)
		sendJSONError(w, "Server error", http.StatusInternalServerError)
		return
	}

	// Create notification for private profiles or when status is pending
	if status == "pending" {
		if err := NotifyFollowRequest(db, followerID, followedID); err != nil {
			log.Printf("Error creating follow request notification: %v", err)
			// Don't return error to user, as the follow request was successful
		}
	}

	// Return success response
	message := "Follow request sent"
	if status == "accepted" {
		message = "Now following user"
	}

	log.Printf("Follow request processed. Status: %s, Message: %s", status, message)

	respondJSON(w, http.StatusOK, map[string]interface{}{
		"success": true,
		"message": message,
		"status":  status,
	})
}

func respondJSON(w http.ResponseWriter, status int, data interface{}) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(data)
}

func HandleFollowRequestResponse(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	if r.Method != http.MethodPost {
		sendJSONError(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	// Get user ID from session
	session, err := GetSession(r, db)
	if err != nil {
		sendJSONError(w, "Not authenticated", http.StatusUnauthorized)
		return
	}

	var data struct {
		RequestID int `json:"requestId"` // Changed from RequestID to requestId to match frontend
	}
	if err := json.NewDecoder(r.Body).Decode(&data); err != nil {
		sendJSONError(w, "Invalid request body", http.StatusBadRequest)
		return
	}

	tx, err := db.Begin()
	if err != nil {
		sendJSONError(w, "Database error", http.StatusInternalServerError)
		return
	}
	defer tx.Rollback()

	// Get the follow request details and verify it's pending
	var followerID int
	var followedID int
	var profileVisibility string
	err = tx.QueryRow(`
        SELECT fr.follower_id, fr.followed_id, u.profile_visibility
        FROM followers fr
        JOIN users u ON u.user_id = fr.followed_id
        WHERE fr.id = ? AND fr.status = 'pending'
    `, data.RequestID).Scan(&followerID, &followedID, &profileVisibility)

	if err == sql.ErrNoRows {
		sendJSONError(w, "Follow request not found", http.StatusNotFound)
		return
	} else if err != nil {
		sendJSONError(w, "Database error", http.StatusInternalServerError)
		return
	}

	// Check if the current user is the one being followed
	if followedID != session.UserID {
		sendJSONError(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	// Get the endpoint path to determine action
	action := strings.TrimPrefix(r.URL.Path, "/api/follow-request/")
	var status string
	if action == "accept" {
		// Update the follow request status
		_, err = tx.Exec(`
			UPDATE followers 
			SET status = 'accepted' 
			WHERE id = ? AND status = 'pending'
		`, data.RequestID)

		if err != nil {
			log.Printf("Error accepting follow request: %v", err)
			sendJSONError(w, "Error updating follow request", http.StatusInternalServerError)
			return
		}

		// Create notification for accepted follow request
		if err := NotifyFollowAccepted(tx, followerID, followedID); err != nil {
			log.Printf("Error creating notification: %v", err)
			// Don't return error for notification failure
		}

		status = "accepted"
	} else if action == "reject" {
		status = "rejected"
		// For reject, we don't need to do anything special
		_, err = tx.Exec(`
			UPDATE followers 
			SET status = ? 
			WHERE id = ?
		`, status, data.RequestID)

		if err != nil {
			sendJSONError(w, "Error updating follow request", http.StatusInternalServerError)
			return
		}
	} else {
		sendJSONError(w, "Invalid action", http.StatusBadRequest)
		return
	}

	if err = tx.Commit(); err != nil {
		sendJSONError(w, "Error committing transaction", http.StatusInternalServerError)
		return
	}

	respondJSON(w, http.StatusOK, map[string]interface{}{
		"success": true,
		"status":  status,
	})
}

// NotifyFollowRequest creates a notification for a follow request
func NotifyFollowRequest(db *sql.DB, followerID, followedID int) error {
    // Get follower's username for the notification message
    var followerUsername string
    err := db.QueryRow("SELECT username FROM users WHERE user_id = ?", followerID).Scan(&followerUsername)
    if err != nil {
        return fmt.Errorf("error getting follower username: %v", err)
    }

    // Create notification
    _, err = db.Exec(`
        INSERT INTO notifications (user_id, type, content, related_user_id, created_at)
        VALUES (?, 'follow_request', ?, ?, CURRENT_TIMESTAMP)
    `, followedID, fmt.Sprintf("%s wants to follow you", followerUsername), followerID)
    
    if err != nil {
        return fmt.Errorf("error creating notification: %v", err)
    }

    return nil
}

func HandleFollowNotification(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    // Handle follow notifications
}
