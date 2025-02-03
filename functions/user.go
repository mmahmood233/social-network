package forum

import (
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net/http"
	"strconv"
	"strings"
)

// InsertUser inserts a new user into the database
func InsertUser(db *sql.DB, user *User) error {
	log.Printf("Attempting to insert user: %+v", user)

	// Set default values
	if user.Gender == "" {
		user.Gender = "Not specified"
	}

	// Check if email or username already exists
	existingUser, err := ValByEmailOrUsername(db, user.Email)
	if err != nil {
		log.Printf("Error checking existing user by email: %v", err)
		return err
	}
	if existingUser != nil {
		log.Printf("User with email %s already exists", user.Email)
		return errors.New("user with this email already exists")
	}

	existingUser, err = ValByEmailOrUsername(db, user.NickName)
	if err != nil {
		log.Printf("Error checking existing user by nickname: %v", err)
		return err
	}
	if existingUser != nil {
		log.Printf("User with nickname %s already exists", user.NickName)
		return errors.New("user with this username already exists")
	}

	// Prepare SQL statement for user insertion
	insertUserSQL := `
		INSERT INTO users (
			nickname, date_of_birth, gender, firstname, lastname, 
			email, password, avatar, about_me, profile_visibility
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
	`
	statement, err := db.Prepare(insertUserSQL)
	if err != nil {
		log.Printf("Error preparing SQL statement: %v", err)
		return fmt.Errorf("error preparing SQL statement: %w", err)
	}
	defer statement.Close()

	// Execute SQL statement
	result, err := statement.Exec(
		user.NickName,
		user.DateOfBirth,
		user.Gender,
		user.FirstName,
		user.LastName,
		user.Email,
		user.Password,
		user.Avatar,
		user.AboutMe,
		user.ProfileVisibility,
	)
	if err != nil {
		log.Printf("Error executing SQL statement: %v", err)
		return fmt.Errorf("error executing SQL statement: %w", err)
	}

	// Get the inserted user ID
	userID, err := result.LastInsertId()
	if err != nil {
		log.Printf("Error getting last insert ID: %v", err)
		return fmt.Errorf("error getting last insert ID: %w", err)
	}

	user.UserID = int(userID)
	log.Printf("New user registered with ID: %d", user.UserID)

	return nil
}

func ValByEmailOrUsername(db *sql.DB, input string) (*User, error) {
	user := &User{}
	query := `
		SELECT user_id, nickname, email, password, firstname, lastname, avatar, about_me, profile_visibility 
		FROM users 
		WHERE email = ? OR nickname = ?
	`

	log.Printf("Attempting to find user by email or username: %s", input)

	err := db.QueryRow(query, input, input).Scan(
		&user.UserID,
		&user.NickName,
		&user.Email,
		&user.Password,
		&user.FirstName,
		&user.LastName,
		&user.Avatar,
		&user.AboutMe,
		&user.ProfileVisibility,
	)

	if err != nil {
		if err == sql.ErrNoRows {
			log.Printf("No user found with email or username: %s", input)
			return nil, nil // Return nil if no user was found
		}
		log.Printf("Error querying user by email or username: %v", err)
		return nil, err
	}

	log.Printf("User found with ID: %d, Email: %s", user.UserID, user.Email)
	return user, nil
}

// GetUserProfile handles fetching a user's profile
func GetUserProfile(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	// Enable CORS
	w.Header().Set("Access-Control-Allow-Origin", "http://localhost:3000")
	w.Header().Set("Access-Control-Allow-Credentials", "true")
	w.Header().Set("Access-Control-Allow-Methods", "GET, OPTIONS")
	w.Header().Set("Access-Control-Allow-Headers", "Content-Type")

	if r.Method == "OPTIONS" {
		w.WriteHeader(http.StatusOK)
		return
	}

	// Get session
	session, err := GetSession(r, db)
	if err != nil {
		log.Printf("Session error: %v", err)
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	// Get target user ID from query parameter
	userIDStr := r.URL.Query().Get("id")
	if userIDStr == "" {
		userIDStr = fmt.Sprintf("%d", session.UserID) // Default to current user
	}

	targetID, err := strconv.Atoi(userIDStr)
	if err != nil {
		log.Printf("Invalid user ID: %v", err)
		http.Error(w, "Invalid user ID", http.StatusBadRequest)
		return
	}

	log.Printf("Received profile request - userID: %d, requesterID: %d", targetID, session.UserID)

	// Fetch user information from the database
	var profile struct {
		UserID            string `json:"userID"`
		Username          string `json:"username"`
		FirstName         string `json:"firstName"`
		LastName          string `json:"lastName"`
		Avatar            string `json:"avatar"`
		Bio               string `json:"bio"`
		ProfileVisibility string `json:"profileVisibility"`
	}

	query := `
		SELECT user_id, nickname as username, firstname, lastname,
		COALESCE(avatar, '/profile/avatar.png') as avatar,
		COALESCE(about_me, '') as bio,
		COALESCE(profile_visibility, 'public') as profile_visibility
		FROM users WHERE user_id = ?`

	log.Printf("Executing query: %s with userID: %d", query, targetID)

	err = db.QueryRow(query, targetID).Scan(
		&profile.UserID,
		&profile.Username,
		&profile.FirstName,
		&profile.LastName,
		&profile.Avatar,
		&profile.Bio,
		&profile.ProfileVisibility,
	)

	if err != nil {
		if err == sql.ErrNoRows {
			log.Printf("User not found in database with ID: %d", targetID)
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success": false,
				"error":   fmt.Sprintf("User with ID %d not found", targetID),
			})
			return
		}
		log.Printf("Database error when fetching user %d: %v", targetID, err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   fmt.Sprintf("Database error: %v", err),
		})
		return
	}

	// Fix avatar URL format
	if profile.Avatar != "" && !strings.HasPrefix(profile.Avatar, "http") {
		profile.Avatar = "http://localhost:8800/" + strings.TrimPrefix(profile.Avatar, "/")
	}

	log.Printf("Retrieved profile for user %s: %+v", profile.UserID, profile)

	// Check if the profile is private and if the requester has access
	if profile.ProfileVisibility == "private" && profile.UserID != fmt.Sprintf("%d", session.UserID) {
		// Check if the requester is following this user
		var isFollowing bool
		followQuery := `
			SELECT EXISTS(
				SELECT 1 FROM followers 
				WHERE follower_id = ? AND followed_id = ? AND status = 'accepted'
			)`
		err = db.QueryRow(followQuery, session.UserID, targetID).Scan(&isFollowing)
		if err != nil {
			log.Printf("Error checking follow status: %v", err)
		}

		if !isFollowing {
			// Return limited profile information
			log.Printf("Returning limited profile for private user %s", profile.UserID)
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success": true,
				"profile": map[string]interface{}{
					"userID":            profile.UserID,
					"username":          profile.Username,
					"avatar":            profile.Avatar,
					"profileVisibility": profile.ProfileVisibility,
				},
				"isPrivate": true,
			})
			return
		}
	}

	// Get following count
	var followingCount int
	followingQuery := `SELECT COUNT(*) FROM followers WHERE follower_id = ? AND status = 'accepted'`
	err = db.QueryRow(followingQuery, targetID).Scan(&followingCount)
	if err != nil {
		log.Printf("Error getting following count: %v", err)
		followingCount = 0
	}

	// Get followers count
	var followersCount int
	followersQuery := `SELECT COUNT(*) FROM followers WHERE followed_id = ? AND status = 'accepted'`
	err = db.QueryRow(followersQuery, targetID).Scan(&followersCount)
	if err != nil {
		log.Printf("Error getting followers count: %v", err)
		followersCount = 0
	}

	// Return full profile information
	log.Printf("Returning full profile for user %s", profile.UserID)

	response := map[string]interface{}{
		"success": true,
		"profile": map[string]interface{}{
			"userID":            profile.UserID,
			"username":          profile.Username,
			"firstName":         profile.FirstName,
			"lastName":          profile.LastName,
			"avatar":            profile.Avatar,
			"bio":               profile.Bio,
			"profileVisibility": profile.ProfileVisibility,
			"followingCount":    followingCount,
			"followersCount":    followersCount,
			"isCurrentUser":     profile.UserID == fmt.Sprintf("%d", session.UserID),
		},
	}

	log.Printf("Sending response: %+v", response)
	if err := json.NewEncoder(w).Encode(response); err != nil {
		log.Printf("Error encoding profile response: %v", err)
		http.Error(w, "Internal server error", http.StatusInternalServerError)
		return
	}
}

func SearchUsers(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")

	query := r.URL.Query().Get("query")
	if query == "" {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Search query is required",
		})
		return
	}

	// Add % before and after to match letters anywhere in the text
	searchPattern := "%" + query + "%"

	rows, err := db.Query(`
		SELECT user_id, nickname, firstname, lastname, avatar
		FROM users
		WHERE LOWER(nickname) LIKE LOWER(?)
		OR LOWER(firstname || ' ' || lastname) LIKE LOWER(?)
		LIMIT 10
	`, searchPattern, searchPattern)

	if err != nil {
		log.Printf("Search query error: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to search users",
		})
		return
	}
	defer rows.Close()

	var users []map[string]interface{}
	for rows.Next() {
		var user struct {
			UserID    int64 // Changed to int64 to match database type
			NickName  string
			FirstName string
			LastName  string
			Avatar    *string
		}
		if err := rows.Scan(&user.UserID, &user.NickName, &user.FirstName, &user.LastName, &user.Avatar); err != nil {
			log.Printf("Error scanning user row: %v", err)
			continue
		}

		// Handle null avatar
		avatarURL := "/profile/avatar.png" // Default avatar path
		if user.Avatar != nil && *user.Avatar != "" {
			if strings.HasPrefix(*user.Avatar, "/uploads/avatars/") {
				avatarURL = *user.Avatar
			} else if !strings.HasPrefix(*user.Avatar, "http") {
				avatarURL = "uploads/avatars/" + *user.Avatar
			} else {
				avatarURL = *user.Avatar
			}
		}

		users = append(users, map[string]interface{}{
			"userId":    fmt.Sprintf("%d", user.UserID), // Convert to string to ensure consistent type
			"nickName":  user.NickName,
			"firstName": user.FirstName,
			"lastName":  user.LastName,
			"avatar":    avatarURL,
		})
	}

	if err = rows.Err(); err != nil {
		log.Printf("Error iterating rows: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error processing search results",
		})
		return
	}

	if err := json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"users":   users,
	}); err != nil {
		log.Printf("Error encoding response: %v", err)
	}
}

func FollowUser(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	session, err := GetSession(r, db)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Not authenticated",
		})
		return
	}

	var data struct {
		TargetUserId string `json:"targetUserId"`
	}
	if err := json.NewDecoder(r.Body).Decode(&data); err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Invalid request data",
		})
		return
	}

	targetID, err := strconv.Atoi(data.TargetUserId)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Invalid target user ID",
		})
		return
	}

	// Check if target user exists
	var userExists bool
	err = db.QueryRow("SELECT EXISTS(SELECT 1 FROM users WHERE user_id = ?)", targetID).Scan(&userExists)
	if err != nil {
		log.Printf("Error checking user existence: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to check user existence",
		})
		return
	}

	if !userExists {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Target user not found",
		})
		return
	}

	// Check if already following
	var exists bool
	err = db.QueryRow("SELECT EXISTS(SELECT 1 FROM followers WHERE follower_id = ? AND followed_id = ? AND status = 'accepted')",
		session.UserID, targetID).Scan(&exists)
	if err != nil {
		log.Printf("Error checking follow status: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to check follow status",
		})
		return
	}

	if exists {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Already following this user",
		})
		return
	}

	// Add follow relationship
	_, err = db.Exec("INSERT INTO followers (follower_id, followed_id, status) VALUES (?, ?, 'pending')",
		session.UserID, targetID)
	if err != nil {
		log.Printf("Error following user: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to follow user",
		})
		return
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
	})
}

func UnfollowUser(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	session, err := GetSession(r, db)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Not authenticated",
		})
		return
	}

	var data struct {
		TargetUserId string `json:"targetUserId"`
	}
	if err := json.NewDecoder(r.Body).Decode(&data); err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Invalid request data",
		})
		return
	}

	targetID, err := strconv.Atoi(data.TargetUserId)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Invalid target user ID",
		})
		return
	}

	// Remove follow relationship
	result, err := db.Exec("DELETE FROM followers WHERE follower_id = ? AND followed_id = ?",
		session.UserID, targetID)
	if err != nil {
		log.Printf("Error unfollowing user: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to unfollow user",
		})
		return
	}

	rowsAffected, err := result.RowsAffected()
	if err != nil {
		log.Printf("Error checking rows affected: %v", err)
	}

	if rowsAffected == 0 {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Not following this user",
		})
		return
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
	})
}

func GetFollowerCount(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	// Enable CORS
	w.Header().Set("Access-Control-Allow-Origin", "http://localhost:3000")
	w.Header().Set("Access-Control-Allow-Credentials", "true")
	w.Header().Set("Access-Control-Allow-Methods", "GET, OPTIONS")
	w.Header().Set("Access-Control-Allow-Headers", "Content-Type")

	if r.Method == "OPTIONS" {
		w.WriteHeader(http.StatusOK)
		return
	}

	w.Header().Set("Content-Type", "application/json")

	if r.Method != http.MethodGet {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	targetIDStr := r.URL.Query().Get("id")
	targetID, err := strconv.Atoi(targetIDStr)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Invalid user ID",
		})
		return
	}

	var followerCount, followingCount int
	err = db.QueryRow("SELECT COUNT(*) FROM followers WHERE followed_id = ? AND status = 'accepted'", targetID).Scan(&followerCount)
	if err != nil {
		log.Printf("Error counting followers: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to count followers",
		})
		return
	}

	err = db.QueryRow("SELECT COUNT(*) FROM followers WHERE follower_id = ? AND status = 'accepted'", targetID).Scan(&followingCount)
	if err != nil {
		log.Printf("Error counting following: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to count following",
		})
		return
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success":        true,
		"followerCount":  followerCount,
		"followingCount": followingCount,
	})
}

func CheckFollowing(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	if r.Method != http.MethodGet {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	session, err := GetSession(r, db)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Not authenticated",
		})
		return
	}

	targetIDStr := r.URL.Query().Get("id")
	targetID, err := strconv.Atoi(targetIDStr)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Invalid target user ID",
		})
		return
	}

	var isFollowing bool
	err = db.QueryRow("SELECT EXISTS(SELECT 1 FROM followers WHERE follower_id = ? AND followed_id = ? AND status = 'accepted')",
		session.UserID, targetID).Scan(&isFollowing)
	if err != nil {
		log.Printf("Error checking follow status: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to check follow status",
		})
		return
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success":     true,
		"isFollowing": isFollowing,
	})
}

// GetUserFollowers returns the list of users who follow the specified user
func GetUserFollowers(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Access-Control-Allow-Origin", "http://localhost:3000")
	w.Header().Set("Access-Control-Allow-Credentials", "true")
	w.Header().Set("Access-Control-Allow-Methods", "GET, OPTIONS")
	w.Header().Set("Access-Control-Allow-Headers", "Content-Type")

	if r.Method == "OPTIONS" {
		w.WriteHeader(http.StatusOK)
		return
	}

	// Get user ID from query parameter
	userIDStr := r.URL.Query().Get("id")
	if userIDStr == "" {
		http.Error(w, "User ID is required", http.StatusBadRequest)
		return
	}

	userID, err := strconv.Atoi(userIDStr)
	if err != nil {
		http.Error(w, "Invalid user ID", http.StatusBadRequest)
		return
	}

	// Get followers list
	query := `
		SELECT u.user_id, u.nickname as username, u.firstname, u.lastname, 
		COALESCE(u.avatar, '/profile/avatar.png') as avatar
		FROM followers f
		JOIN users u ON f.follower_id = u.user_id
		WHERE f.followed_id = ? AND f.status = 'accepted'
		ORDER BY f.created_at DESC`

	rows, err := db.Query(query, userID)
	if err != nil {
		log.Printf("Error querying followers: %v", err)
		http.Error(w, "Database error", http.StatusInternalServerError)
		return
	}
	defer rows.Close()

	var followers []map[string]interface{}
	for rows.Next() {
		var follower struct {
			UserID    string
			Username  string
			FirstName string
			LastName  string
			Avatar    string
		}
		err := rows.Scan(&follower.UserID, &follower.Username, &follower.FirstName,
			&follower.LastName, &follower.Avatar)
		if err != nil {
			log.Printf("Error scanning follower: %v", err)
			continue
		}
		followers = append(followers, map[string]interface{}{
			"userID":    follower.UserID,
			"username":  follower.Username,
			"firstName": follower.FirstName,
			"lastName":  follower.LastName,
			"avatar":    follower.Avatar,
		})
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success":   true,
		"followers": followers,
	})
}

// GetUserFollowing returns the list of users followed by the specified user
func GetUserFollowing(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Access-Control-Allow-Origin", "http://localhost:3000")
	w.Header().Set("Access-Control-Allow-Credentials", "true")
	w.Header().Set("Access-Control-Allow-Methods", "GET, OPTIONS")
	w.Header().Set("Access-Control-Allow-Headers", "Content-Type")

	if r.Method == "OPTIONS" {
		w.WriteHeader(http.StatusOK)
		return
	}

	// Get user ID from query parameter
	userIDStr := r.URL.Query().Get("id")
	if userIDStr == "" {
		http.Error(w, "User ID is required", http.StatusBadRequest)
		return
	}

	userID, err := strconv.Atoi(userIDStr)
	if err != nil {
		http.Error(w, "Invalid user ID", http.StatusBadRequest)
		return
	}

	// Get following list
	query := `
		SELECT u.user_id, u.nickname as username, u.firstname, u.lastname, 
		COALESCE(u.avatar, '/profile/avatar.png') as avatar
		FROM followers f
		JOIN users u ON f.followed_id = u.user_id
		WHERE f.follower_id = ? AND f.status = 'accepted'
		ORDER BY f.created_at DESC`

	rows, err := db.Query(query, userID)
	if err != nil {
		log.Printf("Error querying following: %v", err)
		http.Error(w, "Database error", http.StatusInternalServerError)
		return
	}
	defer rows.Close()

	var following []map[string]interface{}
	for rows.Next() {
		var followedUser struct {
			UserID    string
			Username  string
			FirstName string
			LastName  string
			Avatar    string
		}
		err := rows.Scan(&followedUser.UserID, &followedUser.Username, &followedUser.FirstName,
			&followedUser.LastName, &followedUser.Avatar)
		if err != nil {
			log.Printf("Error scanning following: %v", err)
			continue
		}
		following = append(following, map[string]interface{}{
			"userID":    followedUser.UserID,
			"username":  followedUser.Username,
			"firstName": followedUser.FirstName,
			"lastName":  followedUser.LastName,
			"avatar":    followedUser.Avatar,
		})
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success":   true,
		"following": following,
	})
}
