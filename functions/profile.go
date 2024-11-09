package forum

import (
    "database/sql"
    "encoding/json"
    "net/http"
    "log"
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

func GetProfileVisibility(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")

    userID := r.URL.Query().Get("userId")
    var profileVisibility string
    err := db.QueryRow("SELECT profile_visibility FROM users WHERE user_id = ?", userID).Scan(&profileVisibility)
    if err != nil {
        http.Error(w, "User not found", http.StatusNotFound)
        return
    }

    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "profileVisibility": profileVisibility,
    })
}