package forum

import (
	"database/sql"
	"encoding/base64"
	"errors"
	"fmt"
	"log"
	"net/http"
	"time"
	"encoding/json"
	"golang.org/x/crypto/bcrypt"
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
	err := DeleteExistingSessionsForUser(userID, db)
	if err != nil {
		log.Printf("Error deleting existing sessions: %v", err)
	}

	sessionID := GetSessionID()
	expiresAt := time.Now().Add(24 * time.Hour)
	sessionObj := &Session{
		SessionID: sessionID,
		UserID:    userID,
		ExpiresAt: expiresAt,
	}
	sessionData[sessionID] = sessionObj

	// Also store in database
	_, err = db.Exec(`
		INSERT INTO sessions (session_id, user_id, expires_at) 
		VALUES (?, ?, ?)`,
		sessionID, userID, expiresAt)
	if err != nil {
		log.Printf("Error storing session in database: %v", err)
	}

	cookie := http.Cookie{
		Name:     "session_token",
		Value:    sessionID,
		Path:     "/",
		HttpOnly: true,
		Expires:  expiresAt,
		SameSite: http.SameSiteStrictMode,
		Secure:   false,
	}

	http.SetCookie(w, &cookie)
	return sessionID
}

func DeleteExistingSessionsForUser(userID int, db *sql.DB) error {
	// Delete from memory
	delete(sessionData, GetUserSession(userID))
	
	// Delete from database
	_, err := db.Exec("DELETE FROM sessions WHERE user_id = ?", userID)
	return err
}

func GetUserSession(userID int) string {
	for sessionID, session := range sessionData {
		if session.UserID == userID {
			return sessionID
		}
	}
	return ""
}

func GetSession(r *http.Request, db *sql.DB) (*Session, error) {
	cookie, err := r.Cookie("session_token")
	if err != nil {
		if err == http.ErrNoCookie {
			return nil, errors.New("no session cookie found")
		}
		return nil, err
	}

	sessionID := cookie.Value
	
	// Try memory first
	session, exists := sessionData[sessionID]
	if exists {
		if session.ExpiresAt.Before(time.Now()) {
			delete(sessionData, sessionID)
			RemoveSession(db, sessionID)
			return nil, errors.New("session expired")
		}
		return session, nil
	}

	// If not in memory, try database
	var dbSession Session
	err = db.QueryRow(`
		SELECT session_id, user_id, expires_at 
		FROM sessions 
		WHERE session_id = ? AND expires_at > CURRENT_TIMESTAMP`,
		sessionID).Scan(&dbSession.SessionID, &dbSession.UserID, &dbSession.ExpiresAt)

	if err != nil {
		if err == sql.ErrNoRows {
			return nil, errors.New("invalid session")
		}
		return nil, err
	}

	// Store in memory for next time
	sessionData[sessionID] = &dbSession
	return &dbSession, nil
}

func RemoveSession(db *sql.DB, sessionID string) error {
	// Remove from memory
	delete(sessionData, sessionID)
	
	// Remove from database
	_, err := db.Exec("DELETE FROM sessions WHERE session_id = ?", sessionID)
	return err
}

func SetupCORS(w http.ResponseWriter) {
	w.Header().Set("Access-Control-Allow-Origin", "http://localhost:3000")
	w.Header().Set("Access-Control-Allow-Methods", "POST, GET, OPTIONS, PUT, DELETE")
	w.Header().Set("Access-Control-Allow-Headers", "Accept, Content-Type, Content-Length, Accept-Encoding, X-CSRF-Token, Authorization")
	w.Header().Set("Access-Control-Allow-Credentials", "true")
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
