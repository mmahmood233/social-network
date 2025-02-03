package forum

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"strconv"
)

func UpdateProfileVisibility(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var data struct {
		UserID            int    `json:"userId"`
		ProfileVisibility string `json:"profileVisibility"` // "public" or "private"
	}
	if err := json.NewDecoder(r.Body).Decode(&data); err != nil {
		http.Error(w, "Invalid request", http.StatusBadRequest)
		return
	}

	// Validate input
	if data.ProfileVisibility != "public" && data.ProfileVisibility != "private" {
		http.Error(w, "Invalid profile visibility value", http.StatusBadRequest)
		return
	}

	// Update the user's profile visibility in the database
	_, err := db.Exec("UPDATE users SET profile_visibility = ? WHERE user_id = ?", data.ProfileVisibility, data.UserID)
	if err != nil {
		log.Printf("Database error updating profile visibility: %v", err)
		http.Error(w, "Database error", http.StatusInternalServerError)
		return
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"message": "Profile visibility updated successfully",
	})
}

func UpdateProfile(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var data struct {
		UserID    int    `json:"userId"`
		FirstName string `json:"firstName"`
		LastName  string `json:"lastName"`
		NickName  string `json:"nickName"`
		AboutMe   string `json:"aboutMe"`
		Gender    string `json:"gender"`
	}

	if err := json.NewDecoder(r.Body).Decode(&data); err != nil {
		http.Error(w, "Invalid request", http.StatusBadRequest)
		return
	}

	// Validate input
	if data.UserID == 0 {
		http.Error(w, "User ID is required", http.StatusBadRequest)
		return
	}

	// Validate gender
	if data.Gender != "" && data.Gender != "Male" && data.Gender != "Female" && data.Gender != "Not specified" {
		http.Error(w, "Invalid gender value", http.StatusBadRequest)
		return
	}

	// Check if nickname is already taken by another user
	var existingUserID int
	err := db.QueryRow("SELECT user_id FROM users WHERE nickname = ? AND user_id != ?", data.NickName, data.UserID).Scan(&existingUserID)
	if err != nil && err != sql.ErrNoRows {
		log.Printf("Database error checking nickname: %v", err)
		http.Error(w, "Database error", http.StatusInternalServerError)
		return
	}
	if err == nil {
		http.Error(w, "Username already taken", http.StatusBadRequest)
		return
	}

	// Update the user's profile in the database
	_, err = db.Exec(`
        UPDATE users 
        SET firstname = ?, 
            lastname = ?, 
            nickname = ?,
            about_me = ?,
            gender = ?
        WHERE user_id = ?`,
		data.FirstName,
		data.LastName,
		data.NickName,
		data.AboutMe,
		data.Gender,
		data.UserID,
	)

	if err != nil {
		log.Printf("Database error updating profile: %v", err)
		http.Error(w, "Database error", http.StatusInternalServerError)
		return
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"message": "Profile updated successfully",
	})
}

func GetProfileVisibility(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")

	userID := r.URL.Query().Get("userId")
	if userID == "" {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "User ID is required",
		})
		return
	}

	var profileVisibility string
	err := db.QueryRow("SELECT profile_visibility FROM users WHERE user_id = ?", userID).Scan(&profileVisibility)
	if err != nil {
		if err == sql.ErrNoRows {
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success": false,
				"error":   "User not found",
			})
			return
		}
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to fetch profile visibility",
		})
		return
	}

	if profileVisibility == "" {
		profileVisibility = "public" // Default to public if not set
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success":    true,
		"visibility": profileVisibility,
	})
}

func GetFollowersCount(db *sql.DB, userID int) (int, error) {
	var count int
	query := `
        SELECT COUNT(*) 
        FROM followers 
        WHERE followed_id = ? AND status = 'accepted'
    `
	err := db.QueryRow(query, userID).Scan(&count)
	if err != nil {
		return 0, err
	}
	return count, nil
}

func GetFollowingCount(db *sql.DB, userID int) (int, error) {
	var count int
	query := `
        SELECT COUNT(*) 
        FROM followers 
        WHERE follower_id = ? AND status = 'accepted'
    `
	err := db.QueryRow(query, userID).Scan(&count)
	if err != nil {
		return 0, err
	}
	return count, nil
}

func GetProfile(db *sql.DB, userID int) (map[string]interface{}, error) {
	var user struct {
		UserID    int    `json:"userId"`
		Username  string `json:"username"`
		FirstName string `json:"firstName"`
		LastName  string `json:"lastName"`
		Bio       string `json:"aboutMe"`
		Gender    string `json:"gender"`
		Avatar    string `json:"avatar"`
	}

	query := `
        SELECT user_id, username, first_name, last_name, bio, gender, avatar
        FROM users 
        WHERE user_id = ?
    `

	err := db.QueryRow(query, userID).Scan(
		&user.UserID,
		&user.Username,
		&user.FirstName,
		&user.LastName,
		&user.Bio,
		&user.Gender,
		&user.Avatar,
	)

	if err != nil {
		return nil, err
	}

	// Get followers and following counts
	followersCount, err := GetFollowersCount(db, userID)
	if err != nil {
		return nil, err
	}

	followingCount, err := GetFollowingCount(db, userID)
	if err != nil {
		return nil, err
	}

	return map[string]interface{}{
		"userID":         user.UserID,
		"username":       user.Username,
		"firstName":      user.FirstName,
		"lastName":       user.LastName,
		"bio":           user.Bio,
		"gender":        user.Gender,
		"avatar":        user.Avatar,
		"followersCount": followersCount,
		"followingCount": followingCount,
	}, nil
}

func SearchUsersByUsername(db *sql.DB, query string) ([]map[string]interface{}, error) {
    searchQuery := query + "%"
    rows, err := db.Query(`
        SELECT user_id, username, first_name, last_name, avatar
        FROM users 
        WHERE username LIKE ? 
        ORDER BY username ASC
        LIMIT 20
    `, searchQuery)
    
    if err != nil {
        return nil, err
    }
    defer rows.Close()

    var users []map[string]interface{}
    for rows.Next() {
        var user struct {
            UserID    int
            Username  string
            FirstName string
            LastName  string
            Avatar    string
        }

        err := rows.Scan(&user.UserID, &user.Username, &user.FirstName, &user.LastName, &user.Avatar)
        if err != nil {
            return nil, err
        }

        users = append(users, map[string]interface{}{
            "userID":    user.UserID,
            "username":  user.Username,
            "firstName": user.FirstName,
            "lastName":  user.LastName,
            "avatar":    user.Avatar,
        })
    }

    return users, nil
}

func SearchUsersHandler(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")

    if r.Method != http.MethodGet {
        http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
        return
    }

    query := r.URL.Query().Get("query")
    if query == "" {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": true,
            "message": "No search query provided",
            "users": []interface{}{},
        })
        return
    }

    users, err := SearchUsersByUsername(db, query)
    if err != nil {
        log.Printf("Database error searching users: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Failed to search users",
        })
        return
    }

    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "users":   users,
    })
}

func GetUserProfileWithVisibility(db *sql.DB, targetUserID, currentUserID int) (map[string]interface{}, error) {
    // First get the basic profile info and visibility status
    var user struct {
        UserID            int    `json:"userId"`
        Username          string `json:"username"`
        FirstName         string `json:"firstName"`
        LastName          string `json:"lastName"`
        Bio              string `json:"bio"`
        Gender           string `json:"gender"`
        Avatar           string `json:"avatar"`
        ProfileVisibility string `json:"profileVisibility"`
    }

    query := `
        SELECT user_id, username, first_name, last_name, bio, gender, avatar, profile_visibility
        FROM users 
        WHERE user_id = ?
    `

    err := db.QueryRow(query, targetUserID).Scan(
        &user.UserID,
        &user.Username,
        &user.FirstName,
        &user.LastName,
        &user.Bio,
        &user.Gender,
        &user.Avatar,
        &user.ProfileVisibility,
    )

    if err != nil {
        if err == sql.ErrNoRows {
            return nil, fmt.Errorf("user not found")
        }
        return nil, err
    }

    // Check if the current user is following the target user
    var isFollowing bool
    followQuery := `
        SELECT COUNT(*) 
        FROM followers 
        WHERE follower_id = ? AND following_id = ?
    `
    var followCount int
    err = db.QueryRow(followQuery, currentUserID, targetUserID).Scan(&followCount)
    if err != nil {
        return nil, err
    }
    isFollowing = followCount > 0

    // Create the response with basic info that's always visible
    response := map[string]interface{}{
        "userID":    user.UserID,
        "username":  user.Username,
        "firstName": user.FirstName,
        "lastName":  user.LastName,
        "avatar":    user.Avatar,
        "isPrivate": user.ProfileVisibility == "private",
        "isFollowing": isFollowing,
    }

    // If the profile is public or if the current user is the profile owner,
    // include all information
    if user.ProfileVisibility == "public" || targetUserID == currentUserID {
        // Get followers and following counts
        followersCount, err := GetFollowersCount(db, targetUserID)
        if err != nil {
            return nil, err
        }

        followingCount, err := GetFollowingCount(db, targetUserID)
        if err != nil {
            return nil, err
        }

        response["bio"] = user.Bio
        response["gender"] = user.Gender
        response["followersCount"] = followersCount
        response["followingCount"] = followingCount
        response["canViewDetails"] = true
    } else {
        // For private profiles, only show that the profile is private
        response["canViewDetails"] = false
    }

    return response, nil
}

func GetUserProfileHandler(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")

    if r.Method != http.MethodGet {
        http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
        return
    }

    // Get target user ID from query parameters
    targetUserIDStr := r.URL.Query().Get("userId")
    if targetUserIDStr == "" {
        http.Error(w, "User ID is required", http.StatusBadRequest)
        return
    }

    targetUserID, err := strconv.Atoi(targetUserIDStr)
    if err != nil {
        http.Error(w, "Invalid user ID", http.StatusBadRequest)
        return
    }

    // Get current user ID from session or token
    // For now, let's get it from query parameter. In production, this should come from authentication
    currentUserIDStr := r.URL.Query().Get("currentUserId")
    if currentUserIDStr == "" {
        http.Error(w, "Current user ID is required", http.StatusBadRequest)
        return
    }

    currentUserID, err := strconv.Atoi(currentUserIDStr)
    if err != nil {
        http.Error(w, "Invalid current user ID", http.StatusBadRequest)
        return
    }

    profile, err := GetUserProfileWithVisibility(db, targetUserID, currentUserID)
    if err != nil {
        if err.Error() == "user not found" {
            http.Error(w, "User not found", http.StatusNotFound)
            return
        }
        log.Printf("Error getting user profile: %v", err)
        http.Error(w, "Internal server error", http.StatusInternalServerError)
        return
    }

    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "profile": profile,
    })
}
