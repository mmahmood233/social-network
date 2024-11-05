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
        log.Println(err)
        return
    }
    session, err := GetSession(r, db)
    if err != nil {
        log.Println(err)
        conn.Close()
        return
    }
    client := &Client{Conn: conn, UserID: session.UserID}
    clientsMu.Lock()
    clients[client] = true
    clientsMu.Unlock()
    
    // Send the full user list to the newly connected client
    sendFullUserList(db, client)
    
    defer func() {
        clientsMu.Lock()
        delete(clients, client)
        clientsMu.Unlock()
        conn.Close()
        // Broadcast user status update
        broadcastUserStatus(db, client.UserID, "offline")
    }()
    
    for {
        _, p, err := conn.ReadMessage()
        if err != nil {
            log.Println(err)
            return
        }
        var msg json.RawMessage
        err = json.Unmarshal(p, &msg)
        if err != nil {
            log.Println("Error unmarshaling message:", err)
            continue
        }

        var messageType struct {
            Type string `json:"type"`
        }
        if err := json.Unmarshal(msg, &messageType); err != nil {
            log.Println("Error getting message type:", err)
            continue
        }

        switch messageType.Type {
        case "chat":
            var chatMsg Message
            if err := json.Unmarshal(msg, &chatMsg); err != nil {
                log.Println("Error unmarshaling chat message:", err)
                continue
            }
            handleChatMessage(db, client, &chatMsg)
        case "typing":
            var typingMsg TypingMessage
            if err := json.Unmarshal(msg, &typingMsg); err != nil {
                log.Println("Error unmarshaling typing message:", err)
                continue
            }
            handleTypingMessage(db, client, &typingMsg)
        case "subscribe":
            var subMsg Message
            if err := json.Unmarshal(msg, &subMsg); err != nil {
                log.Println("Error unmarshaling subscribe message:", err)
                continue
            }
            handleSubscribe(client, &subMsg)
        case "new_post":
            var postMsg Message
            if err := json.Unmarshal(msg, &postMsg); err != nil {
                log.Println("Error unmarshaling new post message:", err)
                continue
            }
            handleNewPost(db, &postMsg)
        case "new_comment":
            var commentMsg Message
            if err := json.Unmarshal(msg, &commentMsg); err != nil {
                log.Println("Error unmarshaling new comment message:", err)
                continue
            }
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
        sendErrorMessage(client, "You cannot send messages to yourself.")
        return
    }
    senderName, err := GetUserName(db, msg.SenderID)
    if err != nil {
        log.Println("Error fetching sender's name:", err)
        return
    }
    msg.SenderName = senderName
    // Save the message to the database and get the message ID
    messageID, err := SaveMessage(db, msg)
    if err != nil {
        log.Println("Error saving message:", err)
        return
    }
    msg.ID = messageID

    // Update last message timestamp for the receiver
    _, err = db.Exec("UPDATE users SET last_message_timestamp = ? WHERE user_id = ?", time.Now(), msg.ReceiverID)
    if err != nil {
        log.Printf("Error updating last message timestamp for receiver: %v", err)
    }


    content, ok := msg.Content.(string)
    if !ok {
        log.Println("Error: message content is not a string")
        return
    }
    err = CreateNotification(db, msg.ReceiverID, msg.SenderID, senderName, content)
    if err != nil {
        log.Printf("Error creating notification: %v", err)
    }
    // Send the message only to the sender and receiver
    sendMessageToClients(msg)
    
    // Update chat log for both sender and receiver
    updateChatLog(db, msg.SenderID, msg.ReceiverID)
    updateChatLog(db, msg.ReceiverID, msg.SenderID)
}

func handleSubscribe(client *Client, msg *Message) {
    client.mu.Lock()
    // You can add subscription logic here if needed
    client.mu.Unlock()
}

func sendMessageToClients(msg *Message) {
    messageJSON, err := json.Marshal(msg)
    if err != nil {
        log.Println("Error marshaling message:", err)
        return
    }
    clientsMu.Lock()
    defer clientsMu.Unlock()
    for c := range clients {
        if c.UserID == msg.SenderID || c.UserID == msg.ReceiverID {
            err := c.Conn.WriteMessage(websocket.TextMessage, messageJSON)
            if err != nil {
                log.Println("Error sending message:", err)
            }
        }
    }
}

func GetUserName(db *sql.DB, userID int) (string, error) {
    var nickname string
    err := db.QueryRow("SELECT nickname FROM users WHERE user_id = ?", userID).Scan(&nickname)
    if err != nil {
        return "", err
    }
    return nickname, nil
}

func sendErrorMessage(client *Client, errorMsg string) {
    errorMessage := Message{
        Type:      "error",
        SenderID:  0, // Use 0 to indicate system message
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
    if err != nil {
        return 0, err
    }
    
    return int(messageID), nil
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


func SetUserOnline(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    session, err := GetSession(r, db)
    if err != nil {
        http.Error(w, "Unauthorized", http.StatusUnauthorized)
        return
    }
    broadcastUserStatus(db, session.UserID, "online")
    w.WriteHeader(http.StatusOK)
}

func handleNewPost(db *sql.DB, msg *Message) {
    // Broadcast the new post to all connected clients
    BroadcastToAll(*msg)
}

func handleNewComment(db *sql.DB, msg *Message) {
    // Broadcast the new comment to all connected clients
    BroadcastToAll(*msg)
}

func BroadcastToAll(msg Message) {
    messageJSON, err := json.Marshal(msg)
    if err != nil {
        log.Println("Error marshaling message:", err)
        return
    }
    clientsMu.Lock()
    defer clientsMu.Unlock()
    for client := range clients {
        err := client.Conn.WriteMessage(websocket.TextMessage, messageJSON)
        if err != nil {
            log.Println("Error sending message:", err)
        }
    }
}

func updateChatLog(db *sql.DB, userID, otherUserID int) {
    // Update or insert the chat log entry
    _, err := db.Exec(`
        INSERT INTO chat_logs (user_id, other_user_id, last_interaction)
        VALUES (?, ?, ?)
        ON DUPLICATE KEY UPDATE last_interaction = ?
    `, userID, otherUserID, time.Now(), time.Now())
    if err != nil {
        log.Printf("Error updating chat log: %v", err)
    }
}


func handleTypingMessage(db *sql.DB, client *Client, msg *TypingMessage) {
    msg.SenderID = client.UserID
    // Forward the typing status to the receiver
    sendTypingMessageToClient(msg)
}

func sendTypingMessageToClient(msg *TypingMessage) {
    messageJSON, err := json.Marshal(msg)
    if err != nil {
        log.Println("Error marshaling typing message:", err)
        return
    }
    clientsMu.Lock()
    defer clientsMu.Unlock()
    for c := range clients {
        if c.UserID == msg.ReceiverID {
            err := c.Conn.WriteMessage(websocket.TextMessage, messageJSON)
            if err != nil {
                log.Println("Error sending typing message:", err)
            }
            break
        }
    }
}