package forum

import (
	"database/sql"
	"encoding/json"
	"log"
	"net/http"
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
		UserID            int    `json:"userId"`
		FirstName         string `json:"firstName"`
		LastName          string `json:"lastName"`
		NickName          string `json:"nickName"`
		AboutMe           string `json:"aboutMe"`
		Gender            string `json:"gender"`
		ProfileVisibility string `json:"profileVisibility"`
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
    
    // Validate profile visibility
    if data.ProfileVisibility != "" && data.ProfileVisibility != "public" && data.ProfileVisibility != "private" {
        http.Error(w, "Invalid profile visibility value", http.StatusBadRequest)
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
            gender = ?,
            profile_visibility = ?
        WHERE user_id = ?`,
		data.FirstName,
		data.LastName,
		data.NickName,
		data.AboutMe,
		data.Gender,
		data.ProfileVisibility,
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
