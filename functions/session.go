package forum

import (
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"golang.org/x/crypto/bcrypt"
	"log"
	"net/http"
	"time"
)

var sessionData = make(map[string]*Session)

func GetSessionID() string {
	timestamp := time.Now().UnixNano()
	data := []byte(fmt.Sprintf("%d", timestamp))
	hashedBytes, err := bcrypt.GenerateFromPassword(data, bcrypt.DefaultCost)
	if err != nil {
		return ""
	}
	return base64.URLEncoding.EncodeToString(hashedBytes)
}

func CreateSession(w http.ResponseWriter, userID int, db *sql.DB) string {
	SetupCORS(w)
	log.Printf("Starting session creation for user ID: %d", userID)
	
	// Start a transaction
	tx, err := db.Begin()
	if err != nil {
		log.Printf("Error starting transaction: %v", err)
		return ""
	}
	defer tx.Rollback() // Will rollback if not committed

	// Delete existing sessions within the transaction
	_, err = tx.Exec("DELETE FROM sessions WHERE user_id = ?", userID)
	if err != nil {
		log.Printf("Error deleting existing sessions: %v", err)
		return ""
	}

	sessionID := GetSessionID()
	log.Printf("Generated session ID: %s", sessionID)
	
	expiresAt := time.Now().Add(24 * time.Hour)
	sessionObj := &Session{
		SessionID: sessionID,
		UserID:    userID,
		ExpiresAt: expiresAt,
	}
	sessionData[sessionID] = sessionObj

	cookie := http.Cookie{
		Name:     "session_id",
		Value:    sessionID,
		Path:     "/",
		Domain:   "localhost",
		MaxAge:   86400, // 24 hours
		HttpOnly: true,
		Secure:   false, // Set to false for localhost
		SameSite: http.SameSiteLaxMode,
	}

	http.SetCookie(w, &cookie)
	log.Printf("Set session cookie for user ID: %d with session ID: %s", userID, sessionID)

	// Insert session within the transaction
	expiresAtStr := expiresAt.Format("2006-01-02 15:04:05")
	log.Printf("Inserting session with ID: %s, user ID: %d, expires at: %s", sessionID, userID, expiresAtStr)
	
	_, err = tx.Exec(`
		INSERT INTO sessions (session_id, user_id, expires_at) 
		VALUES (?, ?, ?)`,
		sessionID, userID, expiresAtStr)
	
	if err != nil {
		log.Printf("Error inserting session: %v", err)
		return ""
	}

	// Commit the transaction
	err = tx.Commit()
	if err != nil {
		log.Printf("Error committing transaction: %v", err)
		return ""
	}

	// Verify the session was inserted
	var count int
	err = db.QueryRow("SELECT COUNT(*) FROM sessions WHERE session_id = ?", sessionID).Scan(&count)
	if err != nil {
		log.Printf("Error verifying session insertion: %v", err)
	} else {
		log.Printf("Found %d sessions with ID %s", count, sessionID)
	}

	return sessionID
}

func DeleteExistingSessionsForUser(userID int, db *sql.DB) error {
	log.Printf("Deleting existing sessions for user ID: %d", userID)
	result, err := db.Exec("DELETE FROM sessions WHERE user_id = ?", userID)
	if err != nil {
		return err
	}
	rowsAffected, _ := result.RowsAffected()
	log.Printf("Deleted %d existing sessions", rowsAffected)
	return nil
}

func GetSession(r *http.Request, db *sql.DB) (*Session, error) {
	cookie, err := r.Cookie("session_id")
	if err != nil {
		return nil, err
	}

	var session Session
	var expiresAtStr string

	err = db.QueryRow("SELECT session_id, user_id, expires_at FROM sessions WHERE session_id = ?", 
		cookie.Value).Scan(&session.SessionID, &session.UserID, &expiresAtStr)
	if err != nil {
		return nil, err
	}

	// Parse the expires_at string into time.Time
	session.ExpiresAt, err = time.Parse("2006-01-02 15:04:05", expiresAtStr)
	if err != nil {
		log.Printf("Error parsing expires_at: %v", err)
		return nil, err
	}

	// Check if session has expired
	if time.Now().After(session.ExpiresAt) {
		return nil, fmt.Errorf("session expired")
	}

	return &session, nil
}

func RemoveSession(db *sql.DB, sessionID string) error {
	log.Printf("Removing session: %s", sessionID)

	stmt, err := db.Prepare("DELETE FROM sessions WHERE session_id = ?")
	if err != nil {
		return err
	}
	defer stmt.Close()

	result, err := stmt.Exec(sessionID)
	if err != nil {
		return err
	}

	rowsAffected, _ := result.RowsAffected()
	log.Printf("Session removal affected %d rows", rowsAffected)

	delete(sessionData, sessionID)
	return nil
}

func SetupCORS(w http.ResponseWriter) {
    w.Header().Set("Access-Control-Allow-Origin", "http://localhost:3000")
    w.Header().Set("Access-Control-Allow-Credentials", "true")
    w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
    w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization, Cookie")
}

func CheckSession(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")
	
	session, err := GetSession(r, db)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"loggedIn": false,
			"error": err.Error(),
		})
		return
	}

	user, err := GetUserByID(db, session.UserID)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"loggedIn": false,
			"error": "User not found",
		})
		return
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"loggedIn": true,
		"user": map[string]interface{}{
			"id": user.UserID,
			"username": user.NickName,
			"email": user.Email,
		},
	})
}
