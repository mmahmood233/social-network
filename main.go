package main

import (
    "database/sql"
    "encoding/json"
    "fmt"
    "log"
    "net/http"
    "os"
    _ "github.com/mattn/go-sqlite3"
    forum "forum/functions"
)

var database *sql.DB

func main() {
    var err error
    database, err = sql.Open("sqlite3", "./forum.db")
    if err != nil {
        log.Fatal(err)
    }
    defer database.Close()

    err = forum.ExecuteSQLFile(database, "./schema.sql")
    if err != nil {
        log.Fatalf("Error executing SQL file: %v", err)
    }

    logFile, err := os.OpenFile("log.txt", os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0644)
    if err != nil {
        log.Fatal("Error opening log file:", err)
    }
    defer logFile.Close()
    log.SetOutput(logFile)

    // Serve static files
    http.Handle("/main.css", http.FileServer(http.Dir("temp")))
    // http.HandleFunc("/regToLog.js", ServeJavaScript)
    // http.HandleFunc("/main.js", ServeJavaScript)

    // Main page handler
    http.HandleFunc("/", ServeMainPage)

    // API Routes
    http.HandleFunc("/api/register", corsHandler(func(w http.ResponseWriter, r *http.Request) {
        forum.HandleReg(w, r, database)
    }))
    
    http.HandleFunc("/api/login", corsHandler(func(w http.ResponseWriter, r *http.Request) {
        forum.HandleLogin(w, r, database)
    }))
    
    http.HandleFunc("/api/logout", corsHandler(func(w http.ResponseWriter, r *http.Request) {
        forum.Logout(w, r, database)
    }))
    
    http.HandleFunc("/api/posts", corsHandler(func(w http.ResponseWriter, r *http.Request) {
        forum.GetPosts(w, r, database)
    }))
    
    http.HandleFunc("/api/posts/create", corsHandler(func(w http.ResponseWriter, r *http.Request) {
        forum.CreatePost(w, r, database)
    }))
    
    http.HandleFunc("/api/comments", corsHandler(func(w http.ResponseWriter, r *http.Request) {
        forum.GetComments(w, r, database)
    }))
    
    http.HandleFunc("/api/comments/create", corsHandler(func(w http.ResponseWriter, r *http.Request) {
        err := forum.CreateComment(w, r, database)
        if err != nil {
            log.Printf("Error creating comment: %v", err)
        }
    }))
    
    http.HandleFunc("/api/feedback", corsHandler(func(w http.ResponseWriter, r *http.Request) {
        forum.FeedbackHandler(w, r, database)
    }))
    
    http.HandleFunc("/api/posts/like", corsHandler(func(w http.ResponseWriter, r *http.Request) {
        forum.HandleLikePost(w, r, database)
    }))
    
    http.HandleFunc("/api/posts/dislike", corsHandler(func(w http.ResponseWriter, r *http.Request) {
        forum.HandleDislikePost(w, r, database)
    }))
    
    http.HandleFunc("/api/comments/like", corsHandler(func(w http.ResponseWriter, r *http.Request) {
        forum.HandleLikeComment(w, r, database)
    }))
    
    http.HandleFunc("/api/comments/dislike", corsHandler(func(w http.ResponseWriter, r *http.Request) {
        forum.HandleDislikeComment(w, r, database)
    }))
    
    http.HandleFunc("/ws", func(w http.ResponseWriter, r *http.Request) {
        forum.HandleWebSocket(w, r, database)
    })
    
    http.HandleFunc("/api/messages", corsHandler(func(w http.ResponseWriter, r *http.Request) {
        forum.GetMessages(w, r, database)
    }))
    
    http.HandleFunc("/api/chat", corsHandler(func(w http.ResponseWriter, r *http.Request) {
        forum.GetChatArea(w, r, database)
    }))
    
    http.HandleFunc("/api/notifications", corsHandler(func(w http.ResponseWriter, r *http.Request) {
        forum.GetNotifications(w, r, database)
    }))
    
    http.HandleFunc("/api/notifications/read", corsHandler(func(w http.ResponseWriter, r *http.Request) {
        forum.MarkNotificationAsRead(w, r, database)
    }))
    
    http.HandleFunc("/api/session", corsHandler(func(w http.ResponseWriter, r *http.Request) {
        forum.CheckSession(w, r, database)
    }))
    
    http.HandleFunc("/api/user", corsHandler(func(w http.ResponseWriter, r *http.Request) {
        session, err := forum.GetSession(r, database)
        if err != nil {
            http.Error(w, "Unauthorized", http.StatusUnauthorized)
            return
        }
        json.NewEncoder(w).Encode(map[string]int{"userId": session.UserID})
    }))
    
    http.HandleFunc("/api/user/online", corsHandler(func(w http.ResponseWriter, r *http.Request) {
        forum.SetUserOnline(w, r, database)
    }))

    http.HandleFunc("/api/messages/send", corsHandler(func(w http.ResponseWriter, r *http.Request) {
        forum.HandleSendMessage(w, r, database)
    }))

    port := ":8800"
    log.Printf("Starting server on %s", port)
    fmt.Printf("Starting server on %s\n", port)
    err = http.ListenAndServe(port, nil)
    if err != nil {
        log.Fatalf("Failed to start server: %v", err)
    }
}

func ServeMainPage(w http.ResponseWriter, r *http.Request) {
    http.ServeFile(w, r, "frontend/public/index.html")
}

func ServeJavaScript(w http.ResponseWriter, r *http.Request) {
    http.ServeFile(w, r, "temp/"+r.URL.Path[1:])
}

func corsHandler(handler http.HandlerFunc) http.HandlerFunc {
    return func(w http.ResponseWriter, r *http.Request) {
        w.Header().Set("Access-Control-Allow-Origin", "http://localhost:3000")
        w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
        w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
        w.Header().Set("Access-Control-Allow-Credentials", "true")

        if r.Method == "OPTIONS" {
            w.WriteHeader(http.StatusOK)
            return
        }
        handler(w, r)
    }
}


