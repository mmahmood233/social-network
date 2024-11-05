package forum

import (
    "database/sql"
    "net/http"
    "strconv"
    "log"
    "encoding/json"
    "time"
)

func GetMessages(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    userID, err := strconv.Atoi(r.URL.Query().Get("userId"))
    if err != nil {
        http.Error(w, "Invalid user ID", http.StatusBadRequest)
        return
    }

    session, err := GetSession(r, db)
    if err != nil {
        http.Error(w, "Unauthorized", http.StatusUnauthorized)
        return
    }

    offset, _ := strconv.Atoi(r.URL.Query().Get("offset"))
    limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
    if limit == 0 {
        limit = 10
    }

    totalCount := 0
    err = db.QueryRow("SELECT COUNT(*) FROM messages WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)", 
        session.UserID, userID, userID, session.UserID).Scan(&totalCount)
    if err != nil {
        http.Error(w, err.Error(), http.StatusInternalServerError)
        return
    }

    offset = totalCount - offset - limit
    if offset < 0 {
        limit += offset
        offset = 0
    }

    rows, err := db.Query(`
    SELECT sender_id, receiver_id, content, created_at, sender_name
    FROM messages
    WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)
    ORDER BY created_at ASC
    LIMIT ? OFFSET ?
`, session.UserID, userID, userID, session.UserID, limit, offset)

    if err != nil {
        http.Error(w, err.Error(), http.StatusInternalServerError)
        return
    }
    defer rows.Close()

    var messages []Message
    for rows.Next() {
        var msg Message
        var createdAt time.Time
        if err := rows.Scan(&msg.SenderID, &msg.ReceiverID, &msg.Content, &createdAt, &msg.SenderName); err != nil {
            http.Error(w, err.Error(), http.StatusInternalServerError)
            return
        }
        msg.CreatedAt = createdAt
        msg.Timestamp = createdAt.Format(time.RFC3339)
        messages = append(messages, msg)
    }

    w.Header().Set("Content-Type", "application/json")
    json.NewEncoder(w).Encode(messages)
}

func GetUserNickname(db *sql.DB, userID int) string {
    var nickname string
    err := db.QueryRow("SELECT nickname FROM users WHERE user_id = ?", userID).Scan(&nickname)
    if err != nil {
        return "Unknown"
    }
    return nickname
}

func GetChatArea(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    users, err := GetAllUsersStatus(db)
    if err != nil {
        log.Printf("Error getting users: %v", err)
        http.Error(w, "Failed to get users", http.StatusInternalServerError)
        return
    }

    session, err := GetSession(r, db)
    if err != nil {
        http.Error(w, "Unauthorized", http.StatusUnauthorized)
        return
    }

    recentChats, err := GetRecentChats(db, session.UserID)
    if err != nil {
        log.Printf("Error getting recent chats: %v", err)
        http.Error(w, "Failed to get recent chats", http.StatusInternalServerError)
        return
    }

    response := struct {
        Users       []User       `json:"users"`
        RecentChats []RecentChat `json:"recentChats"`
    }{
        Users:       users,
        RecentChats: recentChats,
    }

    w.Header().Set("Content-Type", "application/json")
    json.NewEncoder(w).Encode(response)
}


func GetRecentChats(db *sql.DB, currentUserID int) ([]RecentChat, error) {
    query := `
        SELECT 
            CASE 
                WHEN sender_id = ? THEN receiver_id 
                ELSE sender_id 
            END AS other_user_id,
            u.nickname AS other_user_name,
            m.content AS last_message
        FROM messages m
        JOIN users u ON u.user_id = CASE 
            WHEN m.sender_id = ? THEN m.receiver_id 
            ELSE m.sender_id 
        END
        WHERE ? IN (sender_id, receiver_id)
        GROUP BY other_user_id
        ORDER BY m.created_at DESC
        LIMIT 10
    `
    rows, err := db.Query(query, currentUserID, currentUserID, currentUserID)
    if err != nil {
        return nil, err
    }
    defer rows.Close()

    var recentChats []RecentChat
    for rows.Next() {
        var chat RecentChat
        err := rows.Scan(&chat.UserID, &chat.UserName, &chat.LastMessage)
        if err != nil {
            return nil, err
        }
        recentChats = append(recentChats, chat)
    }

    return recentChats, nil
}


