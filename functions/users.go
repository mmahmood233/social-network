package forum

import (
	"database/sql"
	"encoding/json"
	"log"
	"net/http"
)

func GetUserList(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	// Get current user's session
	session, err := GetSession(r, db)
	if err != nil {
		log.Printf("Session error in GetUserList: %v", err)
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	// Initialize empty users array
	users := []User{}

	// Query to get users who the current user follows or who follow the current user
	rows, err := db.Query(`
		SELECT DISTINCT u.user_id, u.nickname, u.date_of_birth, u.gender, u.firstname, u.lastname, 
		       u.email, u.avatar, u.about_me, u.profile_visibility
		FROM users u
		JOIN followers f ON (f.follower_id = ? AND f.followed_id = u.user_id) OR (f.follower_id = u.user_id AND f.followed_id = ?)
		WHERE f.status = 'accepted' AND u.user_id != ?
		ORDER BY u.firstname, u.lastname
	`, session.UserID, session.UserID, session.UserID)
	if err != nil {
		log.Printf("Database query error in GetUserList: %v", err)
		// Return empty users array instead of error
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": true,
			"users": users,
		})
		return
	}
	defer rows.Close()

	// Reuse the users variable declared above
	for rows.Next() {
		var user User
		var avatar, aboutMe sql.NullString
		err := rows.Scan(
			&user.UserID,
			&user.NickName,
			&user.DateOfBirth,
			&user.Gender,
			&user.FirstName,
			&user.LastName,
			&user.Email,
			&avatar,
			&aboutMe,
			&user.ProfileVisibility,
		)
		if err != nil {
			log.Printf("Error scanning user row: %v", err)
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}

		// Handle null values
		if avatar.Valid {
			user.Avatar = avatar.String
		}
		if aboutMe.Valid {
			user.AboutMe = aboutMe.String
		}
		if user.ProfileVisibility == "" {
			user.ProfileVisibility = "public" // Default to public if not set
		}

		users = append(users, user)
	}

	if err = rows.Err(); err != nil {
		log.Printf("Error after scanning rows: %v", err)
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	// Create response in the expected format
	response := map[string]interface{}{
		"success": true,
		"users":   users,
	}

	w.Header().Set("Content-Type", "application/json")
	if err := json.NewEncoder(w).Encode(response); err != nil {
		log.Printf("Error encoding response: %v", err)
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
}
