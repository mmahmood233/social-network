package forum

import (
	"database/sql"
	"log"
	"net/http"
	"encoding/json"
	"fmt"
)

// CreateNotification inserts a new notification into the database
func CreateFollowNotification(db *sql.DB, userID int, senderID int, notificationType, message string) error {
    _, err := db.Exec("INSERT INTO notifications (user_id, sender_id, type, message) VALUES (?, ?, ?, ?)", userID, senderID, notificationType, message)
    if err != nil {
        log.Printf("Error creating notification: %v", err)
        return err
    }
    log.Printf("Notification created for user %d from sender %d: %s", userID, senderID, message)
    return nil
}

// NotifyNewFollowRequest creates a notification for a new follow request
func NotifyNewFollowRequest(db *sql.DB, followerID, followedID int) error {
    message := "You have a new follow request"
    return CreateFollowNotification(db, followedID, followerID, "follow_request", message)
}

// NotifyFollowAccepted creates a notification when a follow request is accepted
func NotifyFollowAccepted(executor interface{}, followerID, followedID int) error {
    // Get followed user's username for the notification message
    var followedUsername string
    var err error

    switch e := executor.(type) {
    case *sql.DB:
        err = e.QueryRow("SELECT username FROM users WHERE user_id = ?", followedID).Scan(&followedUsername)
    case *sql.Tx:
        err = e.QueryRow("SELECT username FROM users WHERE user_id = ?", followedID).Scan(&followedUsername)
    default:
        return fmt.Errorf("invalid executor type: must be *sql.DB or *sql.Tx")
    }

    if err != nil {
        return fmt.Errorf("error getting followed username: %v", err)
    }

    // Create notification
    query := `
        INSERT INTO notifications (user_id, type, content, related_user_id, created_at)
        VALUES (?, 'follow_accepted', ?, ?, CURRENT_TIMESTAMP)
    `
    
    var execErr error
    switch e := executor.(type) {
    case *sql.DB:
        _, execErr = e.Exec(query, followerID, fmt.Sprintf("%s has accepted your follow request", followedUsername), followedID)
    case *sql.Tx:
        _, execErr = e.Exec(query, followerID, fmt.Sprintf("%s has accepted your follow request", followedUsername), followedID)
    }

    if execErr != nil {
        return fmt.Errorf("error creating notification: %v", execErr)
    }

    return nil
}

func GetFollowNotifications(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")

    userID := r.URL.Query().Get("userId")
    rows, err := db.Query("SELECT id, sender_id, type, message, created_at, read FROM notifications WHERE user_id = ? ORDER BY created_at DESC", userID)
    if err != nil {
        log.Printf("Error retrieving notifications for user %s: %v", userID, err)
        http.Error(w, "Failed to retrieve notifications", http.StatusInternalServerError)
        return
    }
    defer rows.Close()

    var notifications []Notification
    for rows.Next() {
        var n Notification
        err := rows.Scan(&n.ID, &n.SenderID, &n.Type, &n.Message, &n.CreatedAt, &n.Read)
        if err != nil {
            log.Printf("Error scanning notification for user %s: %v", userID, err)
            continue
        }
        notifications = append(notifications, n)
    }

    json.NewEncoder(w).Encode(map[string]interface{}{
        "success":       true,
        "notifications": notifications,
    })
}