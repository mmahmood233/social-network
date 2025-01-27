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

	cookie := http.Cookie{
		Name:     "session_id",
		Value:    sessionID,
		Path:     "/",
		Domain:   "",
		MaxAge:   86400, // 24 hours
		HttpOnly: true,
		Secure:   false,
		SameSite: http.SameSiteLaxMode,
	}

	http.SetCookie(w, &cookie)

	_, err = db.Exec("INSERT INTO sessions (session_id, user_id, expires_at) VALUES (?, ?, ?)", 
		sessionID, userID, expiresAt)
	if err != nil {
		log.Printf("Error inserting session data: %v", err)
	}

	return sessionID
}

func DeleteExistingSessionsForUser(userID int, db *sql.DB) error {
	_, err := db.Exec("DELETE FROM sessions WHERE user_id = ?", userID)
	return err
}

func GetSession(r *http.Request, db *sql.DB) (*Session, error) {
    // Attempt to retrieve the session cookie
    cookie, err := r.Cookie("session_id")
    if err != nil {
        if err == http.ErrNoCookie {
            log.Printf("Session cookie not found")
            return nil, errors.New("session cookie not found")
        }
        log.Printf("Error retrieving session cookie: %v", err)
        return nil, err
    }

    sessionID := cookie.Value
    var userID int
    var expiresAt time.Time

    // Query the session data from the database
    err = db.QueryRow("SELECT user_id, expires_at FROM sessions WHERE session_id = ?", sessionID).Scan(&userID, &expiresAt)
    if err != nil {
        if err == sql.ErrNoRows {
            log.Printf("Session ID %s not found in database", sessionID)
            return nil, errors.New("invalid session")
        }
        log.Printf("Database error retrieving session: %v", err)
        return nil, err
    }

    // Check if the session is expired
    if expiresAt.Before(time.Now()) {
        log.Printf("Session ID %s has expired", sessionID)
        RemoveSession(db, sessionID) // Remove expired session
        return nil, errors.New("session expired")
    }

    // Return the valid session object
    return &Session{
        SessionID: sessionID,
        UserID:    userID,
        ExpiresAt: expiresAt,
    }, nil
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
    w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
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
