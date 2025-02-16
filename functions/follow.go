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
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	// Set response headers early
	w.Header().Set("Content-Type", "application/json")

	var data struct {
		TargetUserId string `json:"targetUserId"`
	}
	if err := json.NewDecoder(r.Body).Decode(&data); err != nil {
		fmt.Printf("Error decoding request body: %v\n", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Invalid request body",
		})
		return
	}

	fmt.Printf("Received follow request for targetUserId: %s\n", data.TargetUserId)

	followerID, err := GetUserID(r, db)
	if err != nil {
		fmt.Printf("Error getting user ID from session: %v\n", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

	fmt.Printf("Follower ID from session: %d\n", followerID)

	followedID, err := strconv.Atoi(data.TargetUserId)
	if err != nil {
		fmt.Printf("Error converting targetUserId to int: %v\n", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Invalid target user ID",
		})
		return
	}

	// Check if trying to follow self
	if followerID == followedID {
		fmt.Printf("User trying to follow themselves\n")
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Cannot follow yourself",
		})
		return
	}

	fmt.Printf("Converted followed ID: %d\n", followedID)

	// Check if follow_requests table exists, create if not
	_, err = db.Exec(`
		CREATE TABLE IF NOT EXISTS follow_requests (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			follower_id INTEGER NOT NULL,
			followed_id INTEGER NOT NULL,
			status TEXT NOT NULL DEFAULT 'pending',
			created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (follower_id) REFERENCES users(user_id),
			FOREIGN KEY (followed_id) REFERENCES users(user_id)
		)
	`)
	if err != nil {
		fmt.Printf("Error creating follow_requests table: %v\n", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Database error",
		})
		return
	}

	// Check if followers table exists, create if not
	_, err = db.Exec(`
		CREATE TABLE IF NOT EXISTS followers (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			follower_id INTEGER NOT NULL,
			followed_id INTEGER NOT NULL,
			created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (follower_id) REFERENCES users(user_id),
			FOREIGN KEY (followed_id) REFERENCES users(user_id),
			UNIQUE(follower_id, followed_id)
		)
	`)
	if err != nil {
		fmt.Printf("Error creating followers table: %v\n", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Database error",
		})
		return
	}

	// Check if target user exists
	var userExists bool
	err = db.QueryRow("SELECT EXISTS(SELECT 1 FROM users WHERE user_id = ?)", followedID).Scan(&userExists)
	if err != nil {
		fmt.Printf("Error checking if user exists: %v\n", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Database error",
		})
		return
	}

	if !userExists {
		fmt.Printf("Target user does not exist\n")
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "User not found",
		})
		return
	}

	// Check if a follow request already exists
	var existingStatus string
	query := `
		SELECT status FROM follow_requests 
		WHERE follower_id = ? AND followed_id = ?
		ORDER BY id DESC LIMIT 1
	`
	fmt.Printf("Checking existing follow request with query: %s\n", query)
	fmt.Printf("Parameters: followerID=%d, followedID=%d\n", followerID, followedID)

	err = db.QueryRow(query, followerID, followedID).Scan(&existingStatus)
	if err == nil {
		fmt.Printf("Found existing follow request with status: %s\n", existingStatus)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": true,
			"status":  existingStatus,
		})
		return
	} else if err != sql.ErrNoRows {
		fmt.Printf("Error checking existing follow request: %v\n", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Database error",
		})
		return
	}

	fmt.Printf("No existing follow request found\n")

	// Check if the user is private
	var profileVisibility string
	query = "SELECT COALESCE(profile_visibility, 'public') FROM users WHERE user_id = ?"
	fmt.Printf("Checking profile visibility with query: %s\n", query)
	fmt.Printf("Parameter: followedID=%d\n", followedID)

	err = db.QueryRow(query, followedID).Scan(&profileVisibility)
	if err != nil {
		fmt.Printf("Error checking profile visibility: %v\n", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "User not found",
		})
		return
	}

	fmt.Printf("Profile visibility: %s\n", profileVisibility)

	// Set status based on profile visibility
	status := "accepted"
	if strings.ToLower(profileVisibility) == "private" {
		status = "pending"
	}

	fmt.Printf("Setting follow request status to: %s\n", status)

	// Insert into follow_requests table
	query = `
		INSERT INTO follow_requests (follower_id, followed_id, status)
		VALUES (?, ?, ?)
	`
	fmt.Printf("Inserting follow request with query: %s\n", query)
	fmt.Printf("Parameters: followerID=%d, followedID=%d, status=%s\n", followerID, followedID, status)

	result, err := db.Exec(query, followerID, followedID, status)
	if err != nil {
		fmt.Printf("Error inserting follow request: %v\n", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to create follow request",
		})
		return
	}

	// Check if the insert was successful
	rowsAffected, err := result.RowsAffected()
	if err != nil || rowsAffected == 0 {
		fmt.Printf("No rows affected when inserting follow request\n")
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to create follow request",
		})
		return
	}

	fmt.Printf("Successfully inserted follow request\n")

	// If status is accepted, also insert into followers table
	if status == "accepted" {
		query = `
			INSERT INTO followers (follower_id, followed_id)
			VALUES (?, ?)
		`
		fmt.Printf("Inserting into followers table with query: %s\n", query)
		fmt.Printf("Parameters: followerID=%d, followedID=%d\n", followerID, followedID)

		result, err := db.Exec(query, followerID, followedID)
		if err != nil {
			fmt.Printf("Error inserting into followers table: %v\n", err)
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success": false,
				"error":   "Failed to update followers",
			})
			return
		}

		// Check if the insert was successful
		rowsAffected, err := result.RowsAffected()
		if err != nil || rowsAffected == 0 {
			fmt.Printf("No rows affected when inserting into followers table\n")
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success": false,
				"error":   "Failed to update followers",
			})
			return
		}
		fmt.Printf("Successfully inserted into followers table\n")
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"status":  status,
	})
	fmt.Printf("Successfully completed follow request with status: %s\n", status)
}

func GetFollowStatus(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	if r.Method != http.MethodGet {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	// Get the target user ID from query parameters
	targetUserIDStr := r.URL.Query().Get("id")
	targetUserID, err := strconv.Atoi(targetUserIDStr)
	if err != nil {
		http.Error(w, "Invalid user ID", http.StatusBadRequest)
		return
	}

	// Get the current user's ID from the session
	currentUserID, err := GetUserID(r, db)
	if err != nil {
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	// First check for any follow request status (pending or accepted)
	var status string
	query := `
		SELECT status FROM follow_requests 
		WHERE follower_id = ? AND followed_id = ?
		ORDER BY id DESC LIMIT 1
	`
	fmt.Printf("Executing follow request query: %s with currentUserID: %d, targetUserID: %d\n", query, currentUserID, targetUserID)
	err = db.QueryRow(query, currentUserID, targetUserID).Scan(&status)

	if err != nil && err != sql.ErrNoRows {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	if err == nil {
		// If we found a status, return it
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": true,
			"status":  status,
		})
		return
	}

	// If no follow request found, check if following directly
	var isFollowing bool
	query = `
		SELECT EXISTS(
			SELECT 1 FROM followers 
			WHERE follower_id = ? AND followed_id = ?
		)
	`
	fmt.Printf("Executing following query: %s with currentUserID: %d, targetUserID: %d\n", query, currentUserID, targetUserID)
	err = db.QueryRow(query, currentUserID, targetUserID).Scan(&isFollowing)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	if isFollowing {
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": true,
			"status":  "accepted",
		})
		return
	}

	// If neither following nor any request found
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"status":  "none",
	})
}

func GetFollowRequests(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	if r.Method != http.MethodGet {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	userID, err := GetUserID(r, db)
	if err != nil {
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	// Check if follow_requests table exists, create if not
	_, err = db.Exec(`
		CREATE TABLE IF NOT EXISTS follow_requests (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			follower_id INTEGER NOT NULL,
			followed_id INTEGER NOT NULL,
			status TEXT NOT NULL DEFAULT 'pending',
			created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (follower_id) REFERENCES users(user_id),
			FOREIGN KEY (followed_id) REFERENCES users(user_id)
		)
	`)
	if err != nil {
		http.Error(w, "Error creating follow_requests table", http.StatusInternalServerError)
		return
	}

	query := `
		SELECT fr.id, fr.follower_id, fr.status, u.nickname, u.avatar
		FROM follow_requests fr
		JOIN users u ON fr.follower_id = u.id
		WHERE fr.followed_id = ? AND fr.status = 'pending'
	`
	fmt.Printf("Executing follow requests query: %s with userID: %d\n", query, userID)

	rows, err := db.Query(query, userID)
	if err != nil {
		fmt.Printf("Error executing follow requests query: %v\n", err)
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	defer rows.Close()

	var requests []FollowRequest
	for rows.Next() {
		var request FollowRequest
		err := rows.Scan(&request.ID, &request.FollowerID, &request.Status, &request.FollowerNickname, &request.FollowerAvatar)
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		requests = append(requests, request)
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success":  true,
		"requests": requests,
	})
}

func GetUserFollowers(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	if r.Method != http.MethodGet {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	// Extract username from URL path
	username := r.URL.Query().Get("username")
	if username == "" {
		http.Error(w, "Username is required", http.StatusBadRequest)
		return
	}

	// Get user ID from username
	var userID int
	query := "SELECT id FROM users WHERE username = ?"
	fmt.Printf("Executing user ID query: %s with username: %s\n", query, username)
	err := db.QueryRow(query, username).Scan(&userID)
	if err != nil {
		if err == sql.ErrNoRows {
			http.Error(w, "User not found", http.StatusNotFound)
			return
		}
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	// Check if followers table exists, create if not
	_, err = db.Exec(`
		CREATE TABLE IF NOT EXISTS followers (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			follower_id INTEGER NOT NULL,
			followed_id INTEGER NOT NULL,
			created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (follower_id) REFERENCES users(user_id),
			FOREIGN KEY (followed_id) REFERENCES users(user_id),
			UNIQUE(follower_id, followed_id)
		)
	`)
	if err != nil {
		http.Error(w, "Error creating followers table", http.StatusInternalServerError)
		return
	}

	query = `
		SELECT u.user_id, u.nickname, u.firstname, u.lastname, u.avatar
		FROM followers f
		JOIN users u ON f.follower_id = u.user_id
		WHERE f.followed_id = ? AND f.status = 'accepted'
	`
	fmt.Printf("Executing followers query: %s with userID: %d\n", query, userID)

	rows, err := db.Query(query, userID)
	if err != nil {
		fmt.Printf("Error executing followers query: %v\n", err)
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	defer rows.Close()

	var followers []UserFollowInfo
	for rows.Next() {
		var follower UserFollowInfo
		err := rows.Scan(&follower.ID, &follower.Username, &follower.FirstName, &follower.LastName, &follower.Avatar)
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		followers = append(followers, follower)
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"users":   followers,
	})
}

func GetFollowing(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	if r.Method != http.MethodGet {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	// Get user ID from query parameters
	userIDStr := r.URL.Query().Get("userId")
	userID, err := strconv.Atoi(userIDStr)
	if err != nil {
		http.Error(w, "Invalid user ID", http.StatusBadRequest)
		return
	}

	// Check if followers table exists, create if not
	_, err = db.Exec(`
		CREATE TABLE IF NOT EXISTS followers (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			follower_id INTEGER NOT NULL,
			followed_id INTEGER NOT NULL,
			created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
			FOREIGN KEY (follower_id) REFERENCES users(user_id),
			FOREIGN KEY (followed_id) REFERENCES users(user_id),
			UNIQUE(follower_id, followed_id)
		)
	`)
	if err != nil {
		http.Error(w, "Error creating followers table", http.StatusInternalServerError)
		return
	}

	query := `
		SELECT u.user_id, u.nickname, u.firstname, u.lastname, u.avatar
		FROM followers f
		JOIN users u ON f.followed_id = u.user_id
		WHERE f.follower_id = ? AND f.status = 'accepted'
	`
	fmt.Printf("Executing following query: %s with userID: %d\n", query, userID)

	rows, err := db.Query(query, userID)
	if err != nil {
		fmt.Printf("Error executing following query: %v\n", err)
		http.Error(w, err.Error(), http.StatusInternalServerError)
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
			http.Error(w, err.Error(), http.StatusInternalServerError)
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
		"success":   true,
		"following": following,
	})
}
