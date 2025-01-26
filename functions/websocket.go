package forum

import (
    "github.com/gorilla/websocket"
    "net/http"
    "database/sql"
    "log"
    "encoding/json"
    "time"
    "sync"
    "fmt"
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
    msg.CreatedAt = time.Now().Format(time.RFC3339)
    
    if msg.SenderID == msg.ReceiverID {
        sendErrorMessage(client, "You cannot send messages to yourself")
        return
    }

    // Check if the user can send messages
    canMessage, errorMsg := CanMessage(db, msg.SenderID, msg.ReceiverID)
    if !canMessage {
        sendErrorMessage(client, errorMsg)
        return
    }

    senderName, err := GetUserName(db, msg.SenderID)
    if err != nil {
        log.Printf("Error fetching sender's name: %v", err)
        sendErrorMessage(client, "Unable to process your message at this time")
        return
    }
    msg.SenderName = senderName
    
    // Convert content to string if it's not already
    var content string
    switch v := msg.Content.(type) {
    case string:
        content = v
    case map[string]interface{}:
        if str, ok := v["content"].(string); ok {
            content = str
        } else {
            log.Printf("Invalid message content format")
            sendErrorMessage(client, "Invalid message format")
            return
        }
    default:
        log.Printf("Unexpected content type: %T", v)
        sendErrorMessage(client, "Invalid message format")
        return
    }
    msg.Content = content
    
    messageID, err := SaveMessage(db, msg)
    if err != nil {
        log.Printf("Error saving message: %v", err)
        sendErrorMessage(client, "Failed to save your message")
        return
    }
    msg.ID = messageID

    // Create notification for the recipient
    log.Printf("Attempting to create notification for message to receiverID %d", msg.ReceiverID)
    err = CreateNotification(db, msg.ReceiverID, msg.SenderID, senderName, content)
    if err != nil {
        log.Printf("Error creating notification: %v", err)
    }

    // Send the message to connected clients
    sendMessageToClients(msg)
    updateChatLog(db, msg.SenderID, msg.ReceiverID)
    updateChatLog(db, msg.ReceiverID, msg.SenderID)
}

// CanMessage checks if a user can message another user based on privacy settings and follow status
func CanMessage(db *sql.DB, senderID, receiverID int) (bool, string) {
    // Check if receiver has a public profile
    var profileVisibility string
    err := db.QueryRow("SELECT profile_visibility FROM users WHERE user_id = ?", receiverID).Scan(&profileVisibility)
    if err != nil {
        log.Printf("Error checking profile visibility: %v", err)
        return false, "Unable to verify user's profile settings"
    }

    if profileVisibility == "public" {
        return true, ""
    }

    // Check if sender follows receiver OR receiver follows sender
    var isConnected bool
    err = db.QueryRow(`
        SELECT EXISTS(
            SELECT 1 FROM followers 
            WHERE ((follower_id = ? AND followed_id = ?) OR (follower_id = ? AND followed_id = ?))
            AND status = 'accepted'
        )`, senderID, receiverID, receiverID, senderID).Scan(&isConnected)
    
    if err != nil {
        log.Printf("Error checking follow status: %v", err)
        return false, "Unable to verify follow status"
    }

    if !isConnected {
        // Get receiver's nickname for a more personalized message
        var receiverName string
        err = db.QueryRow("SELECT nickname FROM users WHERE user_id = ?", receiverID).Scan(&receiverName)
        if err != nil {
            return false, "You can only message users who follow you or whom you follow"
        }
        return false, fmt.Sprintf("You need to follow %s or they need to follow you before you can send messages", receiverName)
    }
    
    return true, ""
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
        CreatedAt: time.Now().Format(time.RFC3339),
    }
    messageJSON, _ := json.Marshal(errorMessage)
    client.Conn.WriteMessage(websocket.TextMessage, messageJSON)
}

func SaveMessage(db *sql.DB, msg *Message) (int, error) {
    log.Printf("Saving message: %+v", msg)
    
    // Ensure content is a string
    content, ok := msg.Content.(string)
    if !ok {
        return 0, fmt.Errorf("message content must be a string")
    }

    // Insert the message
    result, err := db.Exec(`
        INSERT INTO messages (sender_id, receiver_id, content, created_at, sender_name) 
        VALUES (?, ?, ?, ?, ?)`,
        msg.SenderID, msg.ReceiverID, content, msg.CreatedAt, msg.SenderName)
    if err != nil {
        log.Printf("Error executing message insert: %v", err)
        return 0, err
    }
    
    // Get the message ID
    messageID, err := result.LastInsertId()
    if err != nil {
        log.Printf("Error getting last insert ID: %v", err)
        return 0, err
    }

    log.Printf("Successfully saved message with ID: %d", messageID)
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
    `, userID, otherUserID, time.Now().Format(time.RFC3339), time.Now().Format(time.RFC3339))
    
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
    msg.CreatedAt = time.Now().Format(time.RFC3339)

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

func TestCreateNotification(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    // Sample values for testing
    receiverID := 1 // Replace with an actual user ID
    senderID := 2   // Replace with an actual sender ID
    senderName := "TestUser"
    message := "Test notification message"

    log.Printf("Testing notification creation for receiverID=%d, senderID=%d", receiverID, senderID)

    err := CreateNotification(db, receiverID, senderID, senderName, message)
    if err != nil {
        log.Printf("Test notification creation failed: %v", err)
        http.Error(w, "Failed to create test notification", http.StatusInternalServerError)
        return
    }

    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "message": "Test notification created successfully",
    })
}