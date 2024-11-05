package forum

import (
	"database/sql"
	"net/http"
	"log"
	"encoding/json"
	"time"
	"golang.org/x/crypto/bcrypt"
)

func HandleLogin(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != http.MethodPost {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error": "Method not allowed",
		})
		return
	}

	var credentials struct {
		Username string `json:"username"`
		Password string `json:"password"`
	}

	if err := json.NewDecoder(r.Body).Decode(&credentials); err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error": "Invalid request format",
		})
		return
	}

	user, err := ValByEmailOrUsername(db, credentials.Username)
	if err != nil {
		log.Printf("Error validating user: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error": "Invalid credentials",
		})
		return
	}

	if user == nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error": "Invalid username or password",
		})
		return
	}

	err = bcrypt.CompareHashAndPassword([]byte(user.Password), []byte(credentials.Password))
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error": "Invalid username or password",
		})
		return
	}

	sessionID := CreateSession(w, user.UserID, db)
	if sessionID == "" {
		log.Printf("Error creating session for user: %d", user.UserID)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error": "Error creating session",
		})
		return
	}

	broadcastUserStatus(db, user.UserID, "online")

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"user": map[string]interface{}{
			"id": user.UserID,
			"username": user.NickName,
			"email": user.Email,
		},
		"sessionId": sessionID,
	})
}

func Logout(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")

	session, err := GetSession(r, db)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error": "Session not found",
		})
		return
	}

	err = RemoveSession(db, session.SessionID)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error": "Error removing session",
		})
		return
	}

	http.SetCookie(w, &http.Cookie{
		Name:     "session_id",
		Value:    "",
		Path:     "/",
		HttpOnly: true,
		MaxAge:   -1,
	})

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"message": "Logged out successfully",
	})
}

func IsLoggedIn(r *http.Request, db *sql.DB) bool {
	session, err := GetSession(r, db)
	if err != nil {
		return false
	}
	return session != nil && session.ExpiresAt.After(time.Now())
}

func GetUserByID(db *sql.DB, userID int) (*User, error) {
	user := &User{}
	query := `SELECT user_id, email, nickname FROM users WHERE user_id = ?`
	err := db.QueryRow(query, userID).Scan(&user.UserID, &user.Email, &user.NickName)
	if err != nil {
		return nil, err
	}
	return user, nil
}
