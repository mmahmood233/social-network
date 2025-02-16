package forum

import (
	"database/sql"
	"encoding/json"
	"fmt"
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

func HandleFollow(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var data struct {
		TargetUserId string `json:"targetUserId"`
	}
	if err := json.NewDecoder(r.Body).Decode(&data); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}

	followerID, err := GetUserIDFromSession(r, db)
	if err != nil {
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	followedID, err := strconv.Atoi(data.TargetUserId)
	if err != nil {
		http.Error(w, "Invalid target user ID", http.StatusBadRequest)
		return
	}

	// Check if a follow request already exists
	var existingStatus string
	query := `
		SELECT status FROM follow_requests 
		WHERE follower_id = ? AND followed_id = ?
		ORDER BY id DESC LIMIT 1
	`
	fmt.Printf("Executing follow request query: %s with followerID: %d, followedID: %d\n", query, followerID, followedID)
	err = db.QueryRow(query, followerID, followedID).Scan(&existingStatus)

	if err == nil {
		// If request exists, return its status
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": true,
			"status":  existingStatus,
		})
		return
	} else if err != sql.ErrNoRows {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	// Check if the user is private
	var profileVisibility string
	query = "SELECT COALESCE(profile_visibility, 'public') FROM users WHERE user_id = ?"
	fmt.Printf("Executing profile visibility query: %s with followedID: %d\n", query, followedID)
	err = db.QueryRow(query, followedID).Scan(&profileVisibility)
	if err != nil {
		http.Error(w, "User not found", http.StatusNotFound)
		return
	}

	// Set status based on profile visibility
	status := "accepted"
	if profileVisibility == "private" {
		status = "pending"
	}

	// Insert into follow_requests table
	query = `
		INSERT INTO follow_requests (follower_id, followed_id, status)
		VALUES (?, ?, ?)
	`
	fmt.Printf("Executing follow request insert query: %s with followerID: %d, followedID: %d, status: %s\n", query, followerID, followedID, status)
	_, err = db.Exec(query, followerID, followedID, status)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"status":  status,
	})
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
	currentUserID, err := GetUserIDFromSession(r, db)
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
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": true,
			"status":  "accepted",
		})
		return
	}

	// If neither following nor any request found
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

	userID, err := GetUserIDFromSession(r, db)
	if err != nil {
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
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
		var req FollowRequest
		err := rows.Scan(&req.ID, &req.FollowerID, &req.Status, &req.FollowerNickname, &req.FollowerAvatar)
		if err != nil {
			fmt.Printf("Error scanning follow request row: %v\n", err)
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		fmt.Printf("Found follow request: ID=%d, FollowerID=%d\n", req.ID, req.FollowerID)
		requests = append(requests, req)
	}

	fmt.Printf("Total follow requests found: %d\n", len(requests))
	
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
			http.Error(w, err.Error(), http.StatusInternalServerError)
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
		"success":   true,
		"followers": followers,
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
