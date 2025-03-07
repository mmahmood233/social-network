package forum

import (
    "database/sql"
    "encoding/json"
    "fmt"
    "log"
    "net/http"
    "strings"
    "sync"
    "time"
    "github.com/gorilla/websocket"

)

var upgrader = websocket.Upgrader{
    ReadBufferSize:  1024,
    WriteBufferSize: 1024,
    CheckOrigin: func(r *http.Request) bool {
        origin := r.Header.Get("Origin")
        return origin == "http://localhost:3000"
    },
}

var (
    clients   = make(map[*Client]bool)
    clientsMu sync.Mutex
)

func ValidateSession(db *sql.DB, sessionToken string) (*Session, error) {
    var session Session
    err := db.QueryRow(`
        SELECT session_id, user_id, expires_at 
        FROM sessions 
        WHERE session_id = ? AND expires_at > CURRENT_TIMESTAMP`,
        sessionToken).Scan(&session.SessionID, &session.UserID, &session.ExpiresAt)
    
    if err != nil {
        if err == sql.ErrNoRows {
            return nil, fmt.Errorf("invalid or expired session")
        }
        return nil, fmt.Errorf("database error: %v", err)
    }
    
    return &session, nil
}

func NewClient(userID int, conn *websocket.Conn) *Client {
    return &Client{
        UserID:     userID,
        Connection: conn,
        Groups:     make(map[int]bool),
        mu:         sync.Mutex{},
    }
}

func HandleWebSocket(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    conn, err := upgrader.Upgrade(w, r, nil)
    if err != nil {
        log.Printf("Error upgrading to WebSocket: %v", err)
        return
    }

    // Get session from cookie
    cookie, err := r.Cookie("session_id")
    if err != nil {
        log.Printf("No session cookie found: %v", err)
        conn.Close()
        return
    }

    // Validate session and get user ID
    session, err := ValidateSession(db, cookie.Value)
    if err != nil {
        log.Printf("Invalid session: %v", err)
        conn.Close()
        return
    }

    log.Printf("WebSocket session validated for user: %d", session.UserID)

    client := NewClient(session.UserID, conn)

    clientsMu.Lock()
    clients[client] = true
    clientsMu.Unlock()

    // Update user status in database and notify others
    SetUserOnline(db, client.UserID)
    broadcastUserStatus(db, client.UserID, "online")

    // Send initial list of online users
    sendOnlineUsers(db, client)

    // Set up ping handler
    client.Connection.SetPingHandler(func(appData string) error {
        return client.Connection.WriteControl(websocket.PongMessage, []byte{}, time.Now().Add(10*time.Second))
    })

    // Start a goroutine to handle client messages
    go func() {
        defer func() {
            clientsMu.Lock()
            delete(clients, client)
            clientsMu.Unlock()
            conn.Close()
            // Update user status in database and notify others
            SetUserOffline(db, client.UserID)
            broadcastUserStatus(db, client.UserID, "offline")
        }()

        for {
            messageType, p, err := conn.ReadMessage()
            if err != nil {
                if websocket.IsUnexpectedCloseError(err, websocket.CloseGoingAway, websocket.CloseAbnormalClosure) {
                    log.Printf("WebSocket error: %v", err)
                }
                return
            }

            if messageType == websocket.TextMessage {
                var msg Message
                if err := json.Unmarshal(p, &msg); err != nil {
                    log.Printf("Error unmarshaling message: %v", err)
                    continue
                }

                // Handle different message types
                switch msg.Type {
                case "heartbeat":
                    // Respond to heartbeat
                    conn.WriteMessage(websocket.TextMessage, []byte(`{"type":"heartbeat","content":"pong"}`))
                case "status":
                    // Handle status update
                    if msg.Content != nil {
                        if status, ok := msg.Content.(map[string]interface{})["status"].(string); ok {
                            if status == "offline" {
                                SetUserOffline(db, client.UserID)
                                broadcastUserStatus(db, client.UserID, "offline")
                            }
                        }
                    }
                default:
                    // Handle regular messages
                    handleMessage(db, client, &msg)
                }
            }
        }
    }()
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

// CanSendGroupMessage checks if a user can send messages to a group
func CanSendGroupMessage(db *sql.DB, userID, groupID int) (bool, string) {
    var status string
    err := db.QueryRow(`
        SELECT status FROM group_memberships 
        WHERE user_id = ? AND group_id = ?`, 
        userID, groupID).Scan(&status)
    
    if err == sql.ErrNoRows {
        return false, "You are not a member of this group"
    }
    if err != nil {
        log.Printf("Error checking group membership: %v", err)
        return false, "Unable to verify group membership"
    }

    if status != "accepted" {
        return false, "You must be an accepted member to send messages to this group"
    }

    return true, ""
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

func handleGroupMessage(db *sql.DB, client *Client, msg *Message) {
    msg.SenderID = client.UserID
    msg.CreatedAt = time.Now().Format(time.RFC3339)
    
    // Check if the user can send messages to this group
    canSend, errorMsg := CanSendGroupMessage(db, msg.SenderID, msg.GroupID)
    if !canSend {
        sendErrorMessage(client, errorMsg)
        return
    }

    // Get sender's name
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
    
    // Save the message
    messageID, err := SaveGroupMessage(db, msg)
    if err != nil {
        log.Printf("Error saving group message: %v", err)
        sendErrorMessage(client, "Failed to save your message")
        return
    }
    msg.ID = messageID

    // Get all group members for notifications
    rows, err := db.Query(`
        SELECT user_id FROM group_memberships 
        WHERE group_id = ? AND status = 'accepted' AND user_id != ?`,
        msg.GroupID, msg.SenderID)
    if err != nil {
        log.Printf("Error fetching group members: %v", err)
        return
    }
    defer rows.Close()

    // Create notifications for all group members
    for rows.Next() {
        var receiverID int
        if err := rows.Scan(&receiverID); err != nil {
            log.Printf("Error scanning receiver ID: %v", err)
            continue
        }
        
        // Create notification for each member
        err = CreateNotification(db, receiverID, msg.SenderID, senderName, 
            fmt.Sprintf("New message in group chat: %s", content))
        if err != nil {
            log.Printf("Error creating notification for user %d: %v", receiverID, err)
        }
    }

    // Broadcast the message to all clients subscribed to this group
    sendGroupMessageToClients(msg)
}

func SaveMessage(db *sql.DB, msg *Message) (int, error) {
    log.Printf("Saving message: %+v", msg)
    
    content, ok := msg.Content.(string)
    if !ok {
        return 0, fmt.Errorf("message content must be a string")
    }

    result, err := db.Exec(`
        INSERT INTO messages (sender_id, receiver_id, content, created_at, sender_name) 
        VALUES (?, ?, ?, ?, ?)`,
        msg.SenderID, msg.ReceiverID, content, msg.CreatedAt, msg.SenderName)
    if err != nil {
        log.Printf("Error executing message insert: %v", err)
        return 0, err
    }
    
    messageID, err := result.LastInsertId()
    if err != nil {
        log.Printf("Error getting last insert ID: %v", err)
        return 0, err
    }

    log.Printf("Successfully saved message with ID: %d", messageID)
    return int(messageID), nil
}

func SaveGroupMessage(db *sql.DB, msg *Message) (int, error) {
    log.Printf("Saving group message: %+v", msg)
    
    content, ok := msg.Content.(string)
    if !ok {
        return 0, fmt.Errorf("message content must be a string")
    }

    result, err := db.Exec(`
        INSERT INTO group_messages (group_id, sender_id, content, created_at, sender_name) 
        VALUES (?, ?, ?, ?, ?)`,
        msg.GroupID, msg.SenderID, content, msg.CreatedAt, msg.SenderName)
    if err != nil {
        log.Printf("Error executing group message insert: %v", err)
        return 0, err
    }
    
    messageID, err := result.LastInsertId()
    if err != nil {
        log.Printf("Error getting last insert ID: %v", err)
        return 0, err
    }

    log.Printf("Successfully saved group message with ID: %d", messageID)
    return int(messageID), nil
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
    client.Connection.WriteMessage(websocket.TextMessage, messageJSON)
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
            err := c.Connection.WriteMessage(websocket.TextMessage, messageJSON)
            if err != nil {
                log.Printf("Error sending message: %v", err)
            }
        }
    }
}

func sendGroupMessageToClients(msg *Message) {
    messageJSON, err := json.Marshal(msg)
    if err != nil {
        log.Printf("Error marshaling group message: %v", err)
        return
    }

    clientsMu.Lock()
    defer clientsMu.Unlock()

    for c := range clients {
        if c.Groups[msg.GroupID] {
            err := c.Connection.WriteMessage(websocket.TextMessage, messageJSON)
            if err != nil {
                log.Printf("Error sending group message: %v", err)
            }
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
        err := client.Connection.WriteMessage(websocket.TextMessage, messageJSON)
        if err != nil {
            log.Printf("Error broadcasting message: %v", err)
        }
    }
}

func GetUserName(db *sql.DB, userID int) (string, error) {
    var nickname string
    err := db.QueryRow("SELECT nickname FROM users WHERE user_id = ?", userID).Scan(&nickname)
    return nickname, err
}

func broadcastUserStatus(db *sql.DB, userID int, status string) {
    username, _ := GetUserName(db, userID)
    msg := Message{
        Type:    "status",
        Content: map[string]string{"userID": fmt.Sprint(userID), "username": username, "status": status},
    }
    messageJSON, _ := json.Marshal(msg)

    clientsMu.Lock()
    defer clientsMu.Unlock()
    for c := range clients {
        c.Connection.WriteMessage(websocket.TextMessage, messageJSON)
    }
}

func sendOnlineUsers(db *sql.DB, client *Client) {
    var userList []map[string]string
    
    // Get online users that have a follow relationship with the current user
    rows, err := db.Query(`
        SELECT DISTINCT u.user_id, u.nickname 
        FROM users u 
        JOIN followers f ON (f.follower_id = ? AND f.followed_id = u.user_id) OR (f.follower_id = u.user_id AND f.followed_id = ?) 
        WHERE u.status = 'online' AND f.status = 'accepted' AND u.user_id != ?
    `, client.UserID, client.UserID, client.UserID)
    
    if err != nil {
        log.Printf("Error querying online users with follow relationship: %v", err)
        // Even if there's an error, send an empty user list rather than returning
        msg := Message{
            Type:    "userList",
            Content: []map[string]string{},
        }
        messageJSON, _ := json.Marshal(msg)
        client.Connection.WriteMessage(websocket.TextMessage, messageJSON)
        return
    }
    defer rows.Close()
    
    for rows.Next() {
        var userID int
        var username string
        if err := rows.Scan(&userID, &username); err != nil {
            log.Printf("Error scanning user: %v", err)
            continue
        }
        
        userList = append(userList, map[string]string{
            "userID":   fmt.Sprint(userID),
            "username": username,
            "status":   "online",
        })
    }
    
    // Always send a userList message, even if the list is empty
    msg := Message{
        Type:    "userList",
        Content: userList,
    }
    messageJSON, _ := json.Marshal(msg)
    client.Connection.WriteMessage(websocket.TextMessage, messageJSON)
}

func handleTypingMessage(db *sql.DB, client *Client, msg *TypingMessage) {
    msg.SenderID = client.UserID
    messageJSON, err := json.Marshal(msg)
    if err != nil {
        log.Printf("Error marshaling typing message: %v", err)
        return
    }

    clientsMu.Lock()
    defer clientsMu.Unlock()
    for c := range clients {
        if c.UserID == msg.ReceiverID {
            c.Connection.WriteMessage(websocket.TextMessage, messageJSON)
            break
        }
    }
}

func handleSubscribe(client *Client, msg *Message) {
    client.Groups[msg.GroupID] = true
}

func updateChatLog(db *sql.DB, userID, otherUserID int) {
    _, err := db.Exec(`
        INSERT INTO user_last_messages (user_id, other_user_id, last_message_timestamp)
        VALUES (?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(user_id, other_user_id) 
        DO UPDATE SET last_message_timestamp = CURRENT_TIMESTAMP`,
        userID, otherUserID)
    
    if err != nil {
        log.Printf("Error updating chat log: %v", err)
    }
}

func handleMessage(db *sql.DB, client *Client, msg *Message) {
    switch msg.Type {
    case "chat":
        handleChatMessage(db, client, msg)
    case "groupChat":
        handleGroupMessage(db, client, msg)
    case "typing":
        var typingMsg TypingMessage
        if content, ok := msg.Content.(map[string]interface{}); ok {
            if receiverID, ok := content["receiverId"].(float64); ok {
                typingMsg.ReceiverID = int(receiverID)
            }
            if isTyping, ok := content["isTyping"].(bool); ok {
                typingMsg.IsTyping = isTyping
            }
        }
        handleTypingMessage(db, client, &typingMsg)
    case "subscribe":
        handleSubscribe(client, msg)
    case "groupSubscribe":
        handleGroupSubscribe(db, client, msg)
    case "groupEvent":
        handleGroupEvent(db, client, msg)
    case "groupPostEvent":
        handleGroupPostEvent(db, client, msg)
    default:
        log.Printf("Unknown message type: %s", msg.Type)
    }
}

func SetUserOnline(db *sql.DB, userID int) error {
    _, err := db.Exec("UPDATE users SET status = 'online' WHERE user_id = ?", userID)
    if err != nil {
        return fmt.Errorf("error setting user online: %v", err)
    }
    return nil
}

func SetUserOffline(db *sql.DB, userID int) error {
    _, err := db.Exec("UPDATE users SET status = 'offline' WHERE user_id = ?", userID)
    if err != nil {
        return fmt.Errorf("error setting user offline: %v", err)
    }
    return nil
}

func HandleSendMessage(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    if r.Method != http.MethodPost {
        http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
        return
    }

    // Get session from cookie
    cookie, err := r.Cookie("session_id")
    if err != nil {
        // Try to get session token from Cookie header
        cookieHeader := r.Header.Get("Cookie")
        if cookieHeader != "" {
            cookies := strings.Split(cookieHeader, ";")
            for _, c := range cookies {
                parts := strings.Split(strings.TrimSpace(c), "=")
                if len(parts) == 2 && parts[0] == "session_id" {
                    cookie = &http.Cookie{
                        Name:  "session_id",
                        Value: parts[1],
                    }
                    err = nil
                    break
                }
            }
        }
        if err != nil {
            log.Printf("No session cookie found. Cookie header: %s", cookieHeader)
            http.Error(w, "No session cookie found", http.StatusUnauthorized)
            return
        }
    }

    // Validate session and get user ID
    session, err := ValidateSession(db, cookie.Value)
    if err != nil {
        log.Printf("Invalid session: %v", err)
        http.Error(w, "Invalid session", http.StatusUnauthorized)
        return
    }

    var msg Message
    if err := json.NewDecoder(r.Body).Decode(&msg); err != nil {
        http.Error(w, "Invalid request body", http.StatusBadRequest)
        return
    }

    msg.SenderID = session.UserID
    msg.CreatedAt = time.Now().Format(time.RFC3339)

    // Get sender's name
    senderName, err := GetUserName(db, msg.SenderID)
    if err != nil {
        http.Error(w, "Error getting sender name", http.StatusInternalServerError)
        return
    }
    msg.SenderName = senderName

    if msg.Type == "groupChat" {
        // Check if user can send message to this group
        canSend, errorMsg := CanSendGroupMessage(db, msg.SenderID, msg.GroupID)
        if !canSend {
            http.Error(w, errorMsg, http.StatusForbidden)
            return
        }

        // Save and broadcast group message
        messageID, err := SaveGroupMessage(db, &msg)
        if err != nil {
            http.Error(w, "Error saving group message", http.StatusInternalServerError)
            return
        }
        msg.ID = messageID
        sendGroupMessageToClients(&msg)
    } else {
        // Check if user can send direct message
        canMessage, errorMsg := CanMessage(db, msg.SenderID, msg.ReceiverID)
        if !canMessage {
            http.Error(w, errorMsg, http.StatusForbidden)
            return
        }

        // Save and broadcast direct message
        messageID, err := SaveMessage(db, &msg)
        if err != nil {
            http.Error(w, "Error saving message", http.StatusInternalServerError)
            return
        }
        msg.ID = messageID
        sendMessageToClients(&msg)
    }

    // Update chat logs
    if msg.Type != "groupChat" {
        updateChatLog(db, msg.SenderID, msg.ReceiverID)
        updateChatLog(db, msg.ReceiverID, msg.SenderID)
    }

    w.WriteHeader(http.StatusOK)
    json.NewEncoder(w).Encode(msg)
}

func HandleSetUserOnline(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    // Log the request method and headers for debugging
    log.Printf("HandleSetUserOnline: Method: %s, Content-Type: %s", r.Method, r.Header.Get("Content-Type"))
    
    // Get session from cookie
    cookie, err := r.Cookie("session_id")
    if err != nil {
        log.Printf("No session cookie found: %v", err)
        http.Error(w, "No session cookie found", http.StatusUnauthorized)
        return
    }

    // Validate session and get user ID
    session, err := ValidateSession(db, cookie.Value)
    if err != nil {
        log.Printf("Invalid session: %v", err)
        http.Error(w, "Invalid session", http.StatusUnauthorized)
        return
    }

    log.Printf("Setting user %d online", session.UserID)
    
    // Set user online
    if err := SetUserOnline(db, session.UserID); err != nil {
        log.Printf("Error setting user online: %v", err)
        http.Error(w, "Error setting user online", http.StatusInternalServerError)
        return
    }

    // Broadcast user's online status to all connected clients
    broadcastUserStatus(db, session.UserID, "online")

    w.WriteHeader(http.StatusOK)
    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "message": "User status set to online",
    })
}

func HandleSetUserOffline(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    // Log the request method and headers for debugging
    log.Printf("HandleSetUserOffline: Method: %s, Content-Type: %s", r.Method, r.Header.Get("Content-Type"))
    
    // Get session from cookie
    cookie, err := r.Cookie("session_id")
    if err != nil {
        log.Printf("No session cookie found: %v", err)
        http.Error(w, "No session cookie found", http.StatusUnauthorized)
        return
    }

    // Validate session and get user ID
    session, err := ValidateSession(db, cookie.Value)
    if err != nil {
        log.Printf("Invalid session: %v", err)
        http.Error(w, "Invalid session", http.StatusUnauthorized)
        return
    }

    log.Printf("Setting user %d offline", session.UserID)
    
    // Set user offline
    if err := SetUserOffline(db, session.UserID); err != nil {
        log.Printf("Error setting user offline: %v", err)
        http.Error(w, "Error setting user offline", http.StatusInternalServerError)
        return
    }
    
    // Broadcast user's offline status to all connected clients
    broadcastUserStatus(db, session.UserID, "offline")

    // For all requests, return a success response
    // This handles both regular API calls and beacon requests
    w.WriteHeader(http.StatusOK)
    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "message": "User status set to offline",
    })
}

func handleGroupEvent(db *sql.DB, client *Client, msg *Message) {
    // Extract event type from content
    var eventType string
    var groupID int
    
    if content, ok := msg.Content.(map[string]interface{}); ok {
        if et, ok := content["eventType"].(string); ok {
            eventType = et
        }
        if gid, ok := content["groupId"].(float64); ok {
            groupID = int(gid)
        }
    }
    
    log.Printf("Group event received: %s for group %d from user %d", eventType, groupID, client.UserID)
    
    switch eventType {
    case "newGroup":
        // Broadcast new group creation to all users
        broadcastGroupCreation(db, client, msg)
    case "groupUpdated":
        // Broadcast group update to all members
        broadcastGroupUpdate(db, client, msg)
    case "memberJoined":
        // Broadcast member joined event to all group members
        broadcastMemberEvent(db, client, msg, "joined")
    case "memberLeft":
        // Broadcast member left event to all group members
        broadcastMemberEvent(db, client, msg, "left")
    case "invitation":
        // Send invitation notification to specific user
        sendGroupInvitation(db, client, msg)
    case "joinRequest":
        // Send join request notification to group admin
        sendGroupJoinRequest(db, client, msg)
    case "newEvent":
        // Broadcast new event creation to all group members
        broadcastNewGroupEvent(db, client, msg)
    case "eventResponse":
        // Broadcast event response update to all group members
        broadcastEventResponse(db, client, msg)
    default:
        log.Printf("Unknown group event type: %s", eventType)
    }
}

func handleGroupSubscribe(db *sql.DB, client *Client, msg *Message) {
    if content, ok := msg.Content.(map[string]interface{}); ok {
        if groupID, ok := content["groupId"].(float64); ok {
            // Add group to client's subscribed groups
            client.mu.Lock()
            client.Groups[int(groupID)] = true
            client.mu.Unlock()
            
            log.Printf("User %d subscribed to group %d events", client.UserID, int(groupID))
        }
    }
}

func broadcastGroupCreation(db *sql.DB, client *Client, msg *Message) {
    // Create a new message to broadcast
    broadcastMsg := &Message{
        Type:      "groupEvent",
        Content: map[string]interface{}{
            "eventType": "newGroup",
            "group":     msg.Content.(map[string]interface{})["group"],
        },
        SenderID:  client.UserID,
        CreatedAt: time.Now().Format(time.RFC3339),
    }
    
    // Broadcast to all clients
    clientsMu.Lock()
    for c := range clients {
        if c.UserID != client.UserID { // Don't send back to the sender
            if err := c.Connection.WriteJSON(broadcastMsg); err != nil {
                log.Printf("Error sending group creation event: %v", err)
            }
        }
    }
    clientsMu.Unlock()
}

func broadcastGroupUpdate(db *sql.DB, client *Client, msg *Message) {
    var groupID int
    if content, ok := msg.Content.(map[string]interface{}); ok {
        if gid, ok := content["groupId"].(float64); ok {
            groupID = int(gid)
        }
    }
    
    // Create a new message to broadcast
    broadcastMsg := &Message{
        Type:      "groupEvent",
        Content:   msg.Content,
        SenderID:  client.UserID,
        CreatedAt: time.Now().Format(time.RFC3339),
    }
    
    // Broadcast to all clients subscribed to this group
    clientsMu.Lock()
    for c := range clients {
        c.mu.Lock()
        isSubscribed := c.Groups[groupID]
        c.mu.Unlock()
        
        if isSubscribed {
            if err := c.Connection.WriteJSON(broadcastMsg); err != nil {
                log.Printf("Error sending group update event: %v", err)
            }
        }
    }
    clientsMu.Unlock()
}

func broadcastMemberEvent(db *sql.DB, client *Client, msg *Message, eventAction string) {
    var groupID int
    var userID int
    
    if content, ok := msg.Content.(map[string]interface{}); ok {
        if gid, ok := content["groupId"].(float64); ok {
            groupID = int(gid)
        }
        if uid, ok := content["userId"].(float64); ok {
            userID = int(uid)
        }
    }
    
    // Get user nickname
    var nickname string
    err := db.QueryRow("SELECT nickname FROM users WHERE user_id = ?", userID).Scan(&nickname)
    if err != nil {
        log.Printf("Error getting user nickname: %v", err)
        nickname = "Unknown User"
    }
    
    // Create a new message to broadcast
    broadcastMsg := &Message{
        Type: "groupEvent",
        Content: map[string]interface{}{
            "eventType": "member" + eventAction,
            "groupId":   groupID,
            "userId":    userID,
            "nickname":  nickname,
        },
        SenderID:  client.UserID,
        CreatedAt: time.Now().Format(time.RFC3339),
    }
    
    // Broadcast to all clients subscribed to this group
    clientsMu.Lock()
    for c := range clients {
        c.mu.Lock()
        isSubscribed := c.Groups[groupID]
        c.mu.Unlock()
        
        if isSubscribed {
            if err := c.Connection.WriteJSON(broadcastMsg); err != nil {
                log.Printf("Error sending member event: %v", err)
            }
        }
    }
    clientsMu.Unlock()
}

func sendGroupInvitation(db *sql.DB, client *Client, msg *Message) {
    var inviteeID int
    var groupID int
    var groupTitle string
    
    if content, ok := msg.Content.(map[string]interface{}); ok {
        if iid, ok := content["inviteeId"].(float64); ok {
            inviteeID = int(iid)
        }
        if gid, ok := content["groupId"].(float64); ok {
            groupID = int(gid)
        }
        if gt, ok := content["groupTitle"].(string); ok {
            groupTitle = gt
        }
    }
    
    // Get sender nickname
    var senderNickname string
    err := db.QueryRow("SELECT nickname FROM users WHERE user_id = ?", client.UserID).Scan(&senderNickname)
    if err != nil {
        log.Printf("Error getting sender nickname: %v", err)
        senderNickname = "Someone"
    }
    
    // Create invitation notification
    invitationMsg := &Message{
        Type: "notification",
        Content: map[string]interface{}{
            "type":        "groupInvitation",
            "groupId":     groupID,
            "groupTitle":  groupTitle,
            "inviterId":   client.UserID,
            "inviterName": senderNickname,
            "message":     fmt.Sprintf("%s invited you to join group '%s'", senderNickname, groupTitle),
        },
        SenderID:  client.UserID,
        ReceiverID: inviteeID,
        CreatedAt: time.Now().Format(time.RFC3339),
    }
    
    // Send to the specific user if they're online
    clientsMu.Lock()
    for c := range clients {
        if c.UserID == inviteeID {
            if err := c.Connection.WriteJSON(invitationMsg); err != nil {
                log.Printf("Error sending invitation notification: %v", err)
            }
            break
        }
    }
    clientsMu.Unlock()
}

func sendGroupJoinRequest(db *sql.DB, client *Client, msg *Message) {
    var groupID int
    var groupTitle string
    
    if content, ok := msg.Content.(map[string]interface{}); ok {
        if gid, ok := content["groupId"].(float64); ok {
            groupID = int(gid)
        }
        if gt, ok := content["groupTitle"].(string); ok {
            groupTitle = gt
        }
    }
    
    // Get group creator ID
    var creatorID int
    err := db.QueryRow("SELECT creator_id FROM groups WHERE group_id = ?", groupID).Scan(&creatorID)
    if err != nil {
        log.Printf("Error getting group creator: %v", err)
        return
    }
    
    // Get requester nickname
    var requesterNickname string
    err = db.QueryRow("SELECT nickname FROM users WHERE user_id = ?", client.UserID).Scan(&requesterNickname)
    if err != nil {
        log.Printf("Error getting requester nickname: %v", err)
        requesterNickname = "Someone"
    }
    
    // Create join request notification
    requestMsg := &Message{
        Type: "notification",
        Content: map[string]interface{}{
            "type":          "groupJoinRequest",
            "groupId":       groupID,
            "groupTitle":    groupTitle,
            "requesterId":   client.UserID,
            "requesterName": requesterNickname,
            "message":       fmt.Sprintf("%s requested to join your group '%s'", requesterNickname, groupTitle),
        },
        SenderID:   client.UserID,
        ReceiverID: creatorID,
        CreatedAt:  time.Now().Format(time.RFC3339),
    }
    
    // Send to the group creator if they're online
    clientsMu.Lock()
    for c := range clients {
        if c.UserID == creatorID {
            if err := c.Connection.WriteJSON(requestMsg); err != nil {
                log.Printf("Error sending join request notification: %v", err)
            }
            break
        }
    }
    clientsMu.Unlock()
}

func handleGroupPostEvent(db *sql.DB, client *Client, msg *Message) {
    if msg.Content == nil {
        sendErrorMessage(client, "Invalid group post event format")
        return
    }

    content, ok := msg.Content.(map[string]interface{})
    if !ok {
        sendErrorMessage(client, "Invalid group post event content format")
        return
    }

    eventType, ok := content["eventType"].(string)
    if !ok {
        sendErrorMessage(client, "Missing event type")
        return
    }

    groupID, ok := content["groupId"].(float64)
    if !ok {
        sendErrorMessage(client, "Missing group ID")
        return
    }

    // Check if user is a member of the group
    var isMember bool
    err := db.QueryRow(
        "SELECT EXISTS(SELECT 1 FROM group_memberships WHERE group_id = ? AND user_id = ? AND status = 'accepted')",
        int(groupID), client.UserID,
    ).Scan(&isMember)

    if err != nil || !isMember {
        sendErrorMessage(client, "You must be a member of this group to perform this action")
        return
    }

    switch eventType {
    case "newPost":
        handleNewGroupPost(db, client, msg, content, int(groupID))
    case "newComment":
        handleNewGroupComment(db, client, msg, content, int(groupID))
    case "reaction":
        handleGroupReaction(db, client, msg, content, int(groupID))
    default:
        sendErrorMessage(client, "Unknown group post event type")
    }
}

func handleNewGroupPost(db *sql.DB, client *Client, msg *Message, content map[string]interface{}, groupID int) {
    postContent, ok := content["content"].(string)
    if !ok || strings.TrimSpace(postContent) == "" {
        sendErrorMessage(client, "Post content cannot be empty")
        return
    }

    // Insert post into database
    result, err := db.Exec(
        "INSERT INTO group_posts (group_id, user_id, content, created_at) VALUES (?, ?, ?, ?)",
        groupID, client.UserID, postContent, time.Now(),
    )
    if err != nil {
        log.Printf("Error creating group post: %v", err)
        sendErrorMessage(client, "Failed to create post")
        return
    }

    postID, _ := result.LastInsertId()
    
    // Get user info for the response
    var nickname, avatar string
    err = db.QueryRow("SELECT nickname, avatar FROM users WHERE user_id = ?", client.UserID).Scan(&nickname, &avatar)
    if err != nil {
        log.Printf("Error fetching user info: %v", err)
        nickname = "Unknown User"
    }

    // Create response message
    responseMsg := Message{
        Type: "groupPostEvent",
        Content: map[string]interface{}{
            "eventType": "newPost",
            "groupId": groupID,
            "post": map[string]interface{}{
                "id": postID,
                "userId": client.UserID,
                "content": postContent,
                "createdAt": time.Now().Format(time.RFC3339),
                "nickname": nickname,
                "avatar": avatar,
                "likes": 0,
                "dislikes": 0,
                "userReaction": nil,
            },
        },
        SenderID: client.UserID,
        SenderName: nickname,
        CreatedAt: time.Now().Format(time.RFC3339),
    }

    // Broadcast to all members of the group
    broadcastToGroupMembers(db, groupID, responseMsg)
}

func handleNewGroupComment(db *sql.DB, client *Client, msg *Message, content map[string]interface{}, groupID int) {
    postID, ok := content["postId"].(float64)
    if !ok {
        sendErrorMessage(client, "Missing post ID")
        return
    }

    commentContent, ok := content["content"].(string)
    if !ok || strings.TrimSpace(commentContent) == "" {
        sendErrorMessage(client, "Comment content cannot be empty")
        return
    }

    // Insert comment into database
    result, err := db.Exec(
        "INSERT INTO group_comments (post_id, user_id, content, created_at) VALUES (?, ?, ?, ?)",
        int(postID), client.UserID, commentContent, time.Now(),
    )
    if err != nil {
        log.Printf("Error creating group comment: %v", err)
        sendErrorMessage(client, "Failed to create comment")
        return
    }

    commentID, _ := result.LastInsertId()
    
    // Get user info for the response
    var nickname, avatar string
    err = db.QueryRow("SELECT nickname, avatar FROM users WHERE user_id = ?", client.UserID).Scan(&nickname, &avatar)
    if err != nil {
        log.Printf("Error fetching user info: %v", err)
        nickname = "Unknown User"
    }

    // Create response message
    responseMsg := Message{
        Type: "groupPostEvent",
        Content: map[string]interface{}{
            "eventType": "newComment",
            "groupId": groupID,
            "postId": int(postID),
            "comment": map[string]interface{}{
                "id": commentID,
                "userId": client.UserID,
                "content": commentContent,
                "createdAt": time.Now().Format(time.RFC3339),
                "nickname": nickname,
                "avatar": avatar,
                "likes": 0,
                "dislikes": 0,
                "userReaction": nil,
            },
        },
        SenderID: client.UserID,
        SenderName: nickname,
        CreatedAt: time.Now().Format(time.RFC3339),
    }

    // Broadcast to all members of the group
    broadcastToGroupMembers(db, groupID, responseMsg)
}

func handleGroupReaction(db *sql.DB, client *Client, msg *Message, content map[string]interface{}, groupID int) {
    targetType, ok := content["targetType"].(string)
    if !ok || (targetType != "post" && targetType != "comment") {
        sendErrorMessage(client, "Invalid target type")
        return
    }

    targetID, ok := content["targetId"].(float64)
    if !ok {
        sendErrorMessage(client, "Missing target ID")
        return
    }

    reactionType, ok := content["reactionType"].(string)
    if !ok || (reactionType != "like" && reactionType != "dislike") {
        sendErrorMessage(client, "Invalid reaction type")
        return
    }

    // Start transaction
    tx, err := db.Begin()
    if err != nil {
        sendErrorMessage(client, "Internal server error")
        return
    }
    defer tx.Rollback()

    var table, idColumn string
    if targetType == "post" {
        table = "group_post_reactions"
        idColumn = "post_id"
    } else {
        table = "group_comment_reactions"
        idColumn = "comment_id"
    }

    // Check if user has already reacted
    var existingType string
    err = tx.QueryRow(
        "SELECT type FROM "+table+" WHERE "+idColumn+" = ? AND user_id = ?",
        int(targetID), client.UserID,
    ).Scan(&existingType)

    var action string
    if err == nil {
        // User has already reacted
        if existingType == reactionType {
            // Remove reaction if clicking the same type
            _, err = tx.Exec(
                "DELETE FROM "+table+" WHERE "+idColumn+" = ? AND user_id = ?",
                int(targetID), client.UserID,
            )
            action = "removed"
        } else {
            // Update reaction type if different
            _, err = tx.Exec(
                "UPDATE "+table+" SET type = ? WHERE "+idColumn+" = ? AND user_id = ?",
                reactionType, int(targetID), client.UserID,
            )
            action = "changed"
        }
    } else if err == sql.ErrNoRows {
        // Add new reaction
        _, err = tx.Exec(
            "INSERT INTO "+table+" ("+idColumn+", user_id, type) VALUES (?, ?, ?)",
            int(targetID), client.UserID, reactionType,
        )
        action = "added"
    } else {
        sendErrorMessage(client, "Failed to process reaction")
        return
    }

    if err != nil {
        sendErrorMessage(client, "Failed to update reaction")
        return
    }

    // Get updated reaction counts
    var likes, dislikes int
    err = tx.QueryRow(
        "SELECT COUNT(*) FROM "+table+" WHERE "+idColumn+" = ? AND type = 'like'",
        int(targetID),
    ).Scan(&likes)
    if err != nil {
        sendErrorMessage(client, "Failed to get reaction counts")
        return
    }

    err = tx.QueryRow(
        "SELECT COUNT(*) FROM "+table+" WHERE "+idColumn+" = ? AND type = 'dislike'",
        int(targetID),
    ).Scan(&dislikes)
    if err != nil {
        sendErrorMessage(client, "Failed to get reaction counts")
        return
    }

    // Commit transaction
    if err := tx.Commit(); err != nil {
        sendErrorMessage(client, "Failed to save reaction")
        return
    }

    // Create response message
    responseMsg := Message{
        Type: "groupPostEvent",
        Content: map[string]interface{}{
            "eventType": "reaction",
            "groupId": groupID,
            "targetType": targetType,
            "targetId": int(targetID),
            "userId": client.UserID,
            "reactionType": reactionType,
            "action": action,
            "likes": likes,
            "dislikes": dislikes,
        },
        SenderID: client.UserID,
        CreatedAt: time.Now().Format(time.RFC3339),
    }

    // Broadcast to all members of the group
    broadcastToGroupMembers(db, groupID, responseMsg)
}

func broadcastToGroupMembers(db *sql.DB, groupID int, msg Message) {
    // Get all members of the group
    rows, err := db.Query(
        "SELECT user_id FROM group_memberships WHERE group_id = ? AND status = 'accepted'",
        groupID,
    )
    if err != nil {
        log.Printf("Error fetching group members: %v", err)
        return
    }
    defer rows.Close()

    var memberIDs []int
    for rows.Next() {
        var userID int
        if err := rows.Scan(&userID); err != nil {
            log.Printf("Error scanning member ID: %v", err)
            continue
        }
        memberIDs = append(memberIDs, userID)
    }

    // Convert message to JSON
    msgJSON, err := json.Marshal(msg)
    if err != nil {
        log.Printf("Error marshaling message: %v", err)
        return
    }

    // Send to all connected clients who are members of the group
    clientsMu.Lock()
    for client := range clients {
        for _, memberID := range memberIDs {
            if client.UserID == memberID {
                if err := client.Connection.WriteMessage(websocket.TextMessage, msgJSON); err != nil {
                    log.Printf("Error sending message to client %d: %v", client.UserID, err)
                }
                break
            }
        }
    }
    clientsMu.Unlock()
}

func broadcastNewGroupEvent(db *sql.DB, client *Client, msg *Message) {
    var groupID int
    var eventData map[string]interface{}
    
    if content, ok := msg.Content.(map[string]interface{}); ok {
        if gid, ok := content["groupId"].(float64); ok {
            groupID = int(gid)
        }
        if event, ok := content["event"].(map[string]interface{}); ok {
            eventData = event
        }
    }
    
    if groupID == 0 || eventData == nil {
        log.Printf("Invalid group event data")
        return
    }
    
    // Broadcast to all group members
    broadcastToGroupMembers(db, groupID, *msg)
}

func broadcastEventResponse(db *sql.DB, client *Client, msg *Message) {
    var groupID int
    var eventID int
    
    if content, ok := msg.Content.(map[string]interface{}); ok {
        if gid, ok := content["groupId"].(float64); ok {
            groupID = int(gid)
        }
        if eid, ok := content["eventId"].(float64); ok {
            eventID = int(eid)
        }
    }
    
    if groupID == 0 || eventID == 0 {
        log.Printf("Invalid event response data")
        return
    }
    
    // Broadcast to all group members
    broadcastToGroupMembers(db, groupID, *msg)
}