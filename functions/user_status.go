package forum

import (
	"database/sql"
	"log"
	"time"
)

// StartUserStatusMonitor starts a background goroutine that periodically checks
// for active sessions and updates user statuses accordingly
func StartUserStatusMonitor(db *sql.DB) {
	go func() {
		for {
			UpdateUserStatuses(db)
			// Run every 30 seconds to match frontend ping interval
			time.Sleep(30 * time.Second)
		}
	}()
}

// UpdateUserStatuses updates all user statuses based on their active sessions
func UpdateUserStatuses(db *sql.DB) {
	log.Println("Updating user statuses based on active sessions")
	
	// Get current time in the same format as stored in the database
	currentTime := time.Now().Format("2006-01-02 15:04:05")
	
	// Get all users with active sessions
	rows, err := db.Query(`
		SELECT DISTINCT user_id 
		FROM sessions 
		WHERE expires_at > ?
	`, currentTime)
	
	if err != nil {
		log.Printf("Error querying users with active sessions: %v", err)
		return
	}
	defer rows.Close()
	
	// Create a map of users with active sessions
	activeUsers := make(map[int]bool)
	for rows.Next() {
		var userID int
		if err := rows.Scan(&userID); err != nil {
			log.Printf("Error scanning user ID: %v", err)
			continue
		}
		activeUsers[userID] = true
	}
	
	// Get all users and update their status based on whether they have active sessions
	userRows, err := db.Query("SELECT user_id, status FROM users")
	if err != nil {
		log.Printf("Error querying all users: %v", err)
		return
	}
	defer userRows.Close()
	
	for userRows.Next() {
		var userID int
		var currentStatus string
		if err := userRows.Scan(&userID, &currentStatus); err != nil {
			log.Printf("Error scanning user data: %v", err)
			continue
		}
		
		// Check if user should be online or offline
		shouldBeOnline := activeUsers[userID]
		
		// Only update if status needs to change
		if (shouldBeOnline && currentStatus != "online") || (!shouldBeOnline && currentStatus != "offline") {
			newStatus := "offline"
			if shouldBeOnline {
				newStatus = "online"
			}
			
			// Update user status
			_, err := db.Exec("UPDATE users SET status = ? WHERE user_id = ?", newStatus, userID)
			if err != nil {
				log.Printf("Error updating status for user %d: %v", userID, err)
				continue
			}
			
			// Broadcast status change to connected clients
			broadcastUserStatus(db, userID, newStatus)
		}
	}
	
	log.Println("User statuses updated successfully")
}
