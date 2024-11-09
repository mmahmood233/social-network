package forum

import (
	"database/sql"
	"log"
	"net/http"
	"encoding/json"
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
func NotifyFollowAccepted(db *sql.DB, followerID, followedID int) error {
    message := "Your follow request was accepted"
    return CreateFollowNotification(db, followerID, followedID, "follow_accept", message)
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