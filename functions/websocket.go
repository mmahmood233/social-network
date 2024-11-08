package forum

import (
    "github.com/gorilla/websocket"
    "net/http"
    "database/sql"
    "log"
    "encoding/json"
    "time"
    "sync"
)

type TypingMessage struct {
    Type      string `json:"type"`
    SenderID  int    `json:"senderId"`
    ReceiverID int   `json:"receiverId"`
    IsTyping  bool   `json:"isTyping"`
}

var upgrader = websocket.Upgrader{
    ReadBufferSize:  1024,
    WriteBufferSize: 1024,
    CheckOrigin: func(r *http.Request) bool {
        return true
    },
}

var (
    clients    = make(map[*Client]bool)
    clientsMu  sync.Mutex
)

func HandleWebSocket(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    conn, err := upgrader.Upgrade(w, r, nil)
    if err != nil {
        log.Printf("WebSocket upgrade error: %v", err)
        return
    }

    session, err := GetSession(r, db)
    if err != nil {
        log.Printf("Session validation error in WebSocket: %v", err)
        conn.Close()
        return
    }

    log.Printf("WebSocket session validated for user: %d", session.UserID)

    client := &Client{
        Conn: conn, 
        UserID: session.UserID,
        mu: sync.Mutex{},
    }

    clientsMu.Lock()
    clients[client] = true
    clientsMu.Unlock()
    
    sendFullUserList(db, client)
    
    defer func() {
        clientsMu.Lock()
        delete(clients, client)
        clientsMu.Unlock()
        conn.Close()
        broadcastUserStatus(db, client.UserID, "offline")
    }()
    
    for {
        msgType, p, err := conn.ReadMessage()
        if err != nil {
            if websocket.IsUnexpectedCloseError(err, websocket.CloseGoingAway, websocket.CloseAbnormalClosure) {
                log.Printf("WebSocket error: %v", err)
            }
            break
        }

        if msgType != websocket.TextMessage {
            continue
        }

        var msg json.RawMessage
        if err := json.Unmarshal(p, &msg); err != nil {
            log.Printf("Message parsing error: %v", err)
            continue
        }

        var messageType struct {
            Type string `json:"type"`
        }
        if err := json.Unmarshal(msg, &messageType); err != nil {
            log.Printf("Message type parsing error: %v", err)
            continue
        }

        switch messageType.Type {
        case "chat":
            var chatMsg Message
            json.Unmarshal(msg, &chatMsg)
            handleChatMessage(db, client, &chatMsg)
        case "typing":
            var typingMsg TypingMessage
            json.Unmarshal(msg, &typingMsg)
            handleTypingMessage(db, client, &typingMsg)
        case "subscribe":
            var subMsg Message
            json.Unmarshal(msg, &subMsg)
            handleSubscribe(client, &subMsg)
        case "new_post":
            var postMsg Message
            json.Unmarshal(msg, &postMsg)
            handleNewPost(db, &postMsg)
        case "new_comment":
            var commentMsg Message
            json.Unmarshal(msg, &commentMsg)
            handleNewComment(db, &commentMsg)
        default:
            log.Printf("Unknown message type: %s", messageType.Type)
        }
    }
}

func handleChatMessage(db *sql.DB, client *Client, msg *Message) {
    msg.SenderID = client.UserID
    msg.CreatedAt = time.Now()
    
    if msg.SenderID == msg.ReceiverID {
        sendErrorMessage(client, "Self-messaging not allowed")
        return
    }

    senderName, err := GetUserName(db, msg.SenderID)
    if err != nil {
        log.Printf("Error fetching sender's name: %v", err)
        return
    }
    msg.SenderName = senderName
    
    messageID, err := SaveMessage(db, msg)
    if err != nil {
        log.Printf("Error saving message: %v", err)
        return
    }
    msg.ID = messageID

    _, err = db.Exec("UPDATE users SET last_message_timestamp = ? WHERE user_id = ?", time.Now(), msg.ReceiverID)
    if err != nil {
        log.Printf("Error updating last message timestamp: %v", err)
    }

    content, ok := msg.Content.(string)
    if !ok {
        log.Printf("Invalid message content type")
        return
    }

    err = CreateNotification(db, msg.ReceiverID, msg.SenderID, senderName, content)
    if err != nil {
        log.Printf("Error creating notification: %v", err)
    }

    sendMessageToClients(msg)
    updateChatLog(db, msg.SenderID, msg.ReceiverID)
    updateChatLog(db, msg.ReceiverID, msg.SenderID)
}

func handleSubscribe(client *Client, msg *Message) {
    client.mu.Lock()
    defer client.mu.Unlock()
}

func sendMessageToClients(msg *Message) {
    messageJSON, err := json.Marshal(msg)
    if err != nil {
        log.Printf("Error marshaling message: %v", err)
        return
    }

    clientsMu.Lock()
    defer clientsMu.Unlock()

    for c := range clients {
        if c.UserID == msg.SenderID || c.UserID == msg.ReceiverID {
            err := c.Conn.WriteMessage(websocket.TextMessage, messageJSON)
            if err != nil {
                log.Printf("Error sending message: %v", err)
            }
        }
    }
}

func GetUserName(db *sql.DB, userID int) (string, error) {
    var nickname string
    err := db.QueryRow("SELECT nickname FROM users WHERE user_id = ?", userID).Scan(&nickname)
    return nickname, err
}

func sendErrorMessage(client *Client, errorMsg string) {
    errorMessage := Message{
        Type:      "error",
        SenderID:  0,
        ReceiverID: client.UserID,
        Content:   errorMsg,
        CreatedAt: time.Now(),
    }
    messageJSON, _ := json.Marshal(errorMessage)
    client.Conn.WriteMessage(websocket.TextMessage, messageJSON)
}

func SaveMessage(db *sql.DB, msg *Message) (int, error) {
    result, err := db.Exec("INSERT INTO messages (sender_id, receiver_id, content, created_at, sender_name) VALUES (?, ?, ?, ?, ?)",
        msg.SenderID, msg.ReceiverID, msg.Content, msg.CreatedAt, msg.SenderName)
    if err != nil {
        return 0, err
    }
    
    messageID, err := result.LastInsertId()
    return int(messageID), err
}

func broadcastUserStatus(db *sql.DB, userID int, status string) {
    username, _ := GetUserName(db, userID)
    msg := Message{
        Type:    "user_status",
        SenderID: userID,
        SenderName: username,
        Content: status,
    }
    messageJSON, _ := json.Marshal(msg)
    
    clientsMu.Lock()
    defer clientsMu.Unlock()
    for c := range clients {
        c.Conn.WriteMessage(websocket.TextMessage, messageJSON)
    }
}

func sendFullUserList(db *sql.DB, client *Client) {
    users, _ := GetAllUsersStatus(db)
    userList := make([]map[string]interface{}, 0)
    for _, user := range users {
        status := "offline"
        if HasActiveSession(db, user.UserID) {
            status = "online"
        }
        userList = append(userList, map[string]interface{}{
            "id": user.UserID,
            "name": user.NickName,
            "status": status,
            "lastMessageTimestamp": user.LastMessageTimestamp,
        })
    }

    msg := Message{
        Type: "full_user_list",
        Content: userList,
    }
    messageJSON, _ := json.Marshal(msg)
    client.Conn.WriteMessage(websocket.TextMessage, messageJSON)
}

func handleTypingMessage(db *sql.DB, client *Client, msg *TypingMessage) {
    msg.SenderID = client.UserID
    sendTypingMessageToClient(msg)
}

func sendTypingMessageToClient(msg *TypingMessage) {
    messageJSON, err := json.Marshal(msg)
    if err != nil {
        log.Printf("Error marshaling typing message: %v", err)
        return
    }
    
    clientsMu.Lock()
    defer clientsMu.Unlock()
    for c := range clients {
        if c.UserID == msg.ReceiverID {
            c.Conn.WriteMessage(websocket.TextMessage, messageJSON)
            break
        }
    }
}

func BroadcastToAll(msg Message) {
    messageJSON, err := json.Marshal(msg)
    if err != nil {
        log.Printf("Error marshaling broadcast message: %v", err)
        return
    }
    
    clientsMu.Lock()
    defer clientsMu.Unlock()
    
    for client := range clients {
        err := client.Conn.WriteMessage(websocket.TextMessage, messageJSON)
        if err != nil {
            log.Printf("Error broadcasting message: %v", err)
        }
    }
}

func handleNewPost(db *sql.DB, msg *Message) {
    BroadcastToAll(*msg)
}

func handleNewComment(db *sql.DB, msg *Message) {
    BroadcastToAll(*msg)
}

func updateChatLog(db *sql.DB, userID, otherUserID int) {
    _, err := db.Exec(`
        INSERT INTO chat_logs (user_id, other_user_id, last_interaction)
        VALUES (?, ?, ?)
        ON DUPLICATE KEY UPDATE last_interaction = ?
    `, userID, otherUserID, time.Now(), time.Now())
    
    if err != nil {
        log.Printf("Error updating chat log: %v", err)
    }
}

func SetUserOnline(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    session, err := GetSession(r, db)
    if err != nil {
        http.Error(w, "Unauthorized", http.StatusUnauthorized)
        return
    }
    
    broadcastUserStatus(db, session.UserID, "online")
    w.WriteHeader(http.StatusOK)
}

func HandleSendMessage(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")
    
    var msg Message
    err := json.NewDecoder(r.Body).Decode(&msg)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Invalid message format",
        })
        return
    }
    
    session, err := GetSession(r, db)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Unauthorized",
        })
        return
    }

    msg.SenderID = session.UserID
    msg.CreatedAt = time.Now()

    messageID, err := SaveMessage(db, &msg)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Failed to send message",
        })
        return
    }

    msg.ID = messageID
    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "message": msg,
    })
}
