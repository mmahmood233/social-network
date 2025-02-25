package main

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"
	"strings"
	forum "forum/functions"

	_ "github.com/mattn/go-sqlite3"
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

	// Serve avatar files from uploads directory
	http.Handle("/uploads/", http.StripPrefix("/uploads/", http.FileServer(http.Dir("./uploads"))))

	// Main page handler
	http.HandleFunc("/", ServeMainPage)

	// API Routes
	http.HandleFunc("/api/register", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.HandleReg(w, r, database)
	})))

	http.HandleFunc("/api/login", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.HandleLogin(w, r, database)
	})))

	http.HandleFunc("/api/session", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.CheckSession(w, r, database)
	})))

	http.HandleFunc("/api/logout", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.Logout(w, r, database)
	})))

	http.HandleFunc("/api/posts", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.GetPosts(w, r, database)
	})))

	http.HandleFunc("/api/user/posts", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.GetUserPosts(w, r, database)
	})))

	http.HandleFunc("/api/posts/user/", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		userId := strings.TrimPrefix(r.URL.Path, "/api/posts/user/")
		q := r.URL.Query()
		q.Set("userId", userId)
		r.URL.RawQuery = q.Encode()
		forum.GetUserPosts(w, r, database)
	})))

	http.HandleFunc("/api/posts/liked/", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		userId := strings.TrimPrefix(r.URL.Path, "/api/posts/liked/")
		q := r.URL.Query()
		q.Set("userId", userId)
		r.URL.RawQuery = q.Encode()
		forum.HandleLikePost(w, r, database)
	})))

	http.HandleFunc("/api/posts/create", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.CreatePost(w, r, database)
	})))

	http.HandleFunc("/api/posts/upload-image", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.HandlePostImageUpload(w, r, database)
	})))

	http.HandleFunc("/api/comments", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.GetComments(w, r, database)
	})))

	http.HandleFunc("/api/comments/create", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		err := forum.CreateComment(w, r, database)
		if err != nil {
			log.Printf("Error creating comment: %v", err)
		}
	})))

	http.HandleFunc("/api/feedback", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.FeedbackHandler(w, r, database)
	})))

	http.HandleFunc("/api/posts/like", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.HandleLikePost(w, r, database)
	})))

	http.HandleFunc("/api/posts/dislike", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.HandleDislikePost(w, r, database)
	})))

	http.HandleFunc("/api/comments/like", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.HandleLikeComment(w, r, database)
	})))

	http.HandleFunc("/api/comments/dislike", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.HandleDislikeComment(w, r, database)
	})))

	http.HandleFunc("/ws", func(w http.ResponseWriter, r *http.Request) {
		forum.HandleWebSocket(w, r, database)
	})

	http.HandleFunc("/api/notifications", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.GetNotifications(w, r, database)
	})))

	http.HandleFunc("/api/user", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		session, err := forum.GetSession(r, database)
		if err != nil {
			http.Error(w, "Unauthorized", http.StatusUnauthorized)
			return
		}
		json.NewEncoder(w).Encode(map[string]interface{}{
			"userId": session.UserID,
		})
	})))

	http.HandleFunc("/api/user/online", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.HandleSetUserOnline(w, r, database)
	})))

	http.HandleFunc("/api/messages/send", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.HandleSendMessage(w, r, database)
	})))

	http.HandleFunc("/api/messages", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.GetMessages(w, r, database)
	})))

	http.HandleFunc("/api/messages/can-message", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.CanMessageHandler(w, r, database)
	})))

	http.HandleFunc("/api/follow", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.HandleFollow(w, r, database)
	})))

	http.HandleFunc("/api/unfollow", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.HandleUnfollow(w, r, database)
	})))

	http.HandleFunc("/api/follow/status", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.GetFollowStatus(w, r, database)
	})))

	http.HandleFunc("/api/follow-requests", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.GetFollowRequests(w, r, database)
	})))

	http.HandleFunc("/api/follow-request/", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		// Extract action from URL path
		action := strings.TrimPrefix(r.URL.Path, "/api/follow-request/")
		if action != "accept" && action != "reject" {
			http.Error(w, "Invalid action", http.StatusBadRequest)
			return
		}
		forum.HandleFollowRequestResponse(w, r, database)
	})))

	http.HandleFunc("/api/followers", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.GetUserFollowers(w, r, database)
	})))

	http.HandleFunc("/api/following", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.GetFollowing(w, r, database)
	})))

	http.HandleFunc("/api/profile/visibility", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.GetProfileVisibility(w, r, database)
	})))

	http.HandleFunc("/api/userlist", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.GetUserList(w, r, database)
	})))

	http.HandleFunc("/api/users/", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasSuffix(r.URL.Path, "/followers") {
			username := strings.TrimSuffix(strings.TrimPrefix(r.URL.Path, "/api/users/"), "/followers")
			r.URL.Query().Set("username", username)
			forum.GetUserFollowers(w, r, database)
			return
		}
		// Handle other user routes...
	})))

	http.HandleFunc("/api/profile", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == "GET" {
			forum.GetUserProfile(w, r, database)
		} else if r.Method == "PUT" {
			forum.UpdateProfile(w, r, database)
		}
	})))

	http.HandleFunc("/api/user/profile", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.GetUserProfile(w, r, database)
	})))

	http.HandleFunc("/api/user/update-profile", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.UpdateProfile(w, r, database)
	})))

	http.HandleFunc("/api/users/search", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.SearchUsers(w, r, database)
	})))

	http.HandleFunc("/api/group/events", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.GetGroupEvents(w, r, database)
	})))

	http.HandleFunc("/api/group/events/create", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.CreateGroupEvent(w, r, database)
	})))

	http.HandleFunc("/api/group/events/respond", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.RespondToEvent(w, r, database)
	})))

	// Group routes
	http.HandleFunc("/api/groups", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodPost {
			forum.CreateGroup(w, r, database)
			return
		}
		forum.GetGroups(w, r, database)
	})))

	http.HandleFunc("/api/groups/join", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.RequestToJoinGroup(w, r, database)
	})))

	http.HandleFunc("/api/groups/requests", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodGet {
			forum.GetGroupJoinRequests(w, r, database)
			return
		}
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
	})))

	http.HandleFunc("/api/groups/requests/accept", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.AcceptJoinRequest(w, r, database)
	})))

	http.HandleFunc("/api/groups/requests/reject", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.RejectJoinRequest(w, r, database)
	})))

	http.HandleFunc("/api/groups/invite", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.InviteToGroup(w, r, database)
	})))

	http.HandleFunc("/api/groups/invitations", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.GetUserInvitations(w, r, database)
	})))

	http.HandleFunc("/api/groups/invitations/respond", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.RespondToInvitation(w, r, database)
	})))

	// Group post routes
	http.HandleFunc("/api/groups/posts/create", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.CreateGroupPost(w, r, database)
	})))

	http.HandleFunc("/api/groups/posts", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.GetGroupPosts(w, r, database)
	})))

	// Group events routes
	http.HandleFunc("/api/groups/events/create", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.CreateGroupEvent(w, r, database)
	})))

	http.HandleFunc("/api/groups/events/respond", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.RespondToEvent(w, r, database)
	})))

	http.HandleFunc("/api/groups/events", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.GetGroupEvents(w, r, database)
	})))

	// Group chat endpoints
	http.HandleFunc("/api/chat/group/", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		log.Printf("Group chat request received: %s %s", r.Method, r.URL.Path)
		
		// Extract group ID and check if it's a messages endpoint
		pathParts := strings.Split(strings.TrimPrefix(r.URL.Path, "/api/chat/group/"), "/")
		log.Printf("Path parts after trim: %v", pathParts)
		
		if len(pathParts) >= 2 && pathParts[1] == "messages" {
			if r.Method == "GET" {
				forum.GetGroupMessages(w, r, database)
			} else if r.Method == "POST" {
				forum.SendGroupMessage(w, r, database)
			} else {
				w.WriteHeader(http.StatusMethodNotAllowed)
			}
		} else {
			log.Printf("Invalid group chat path: %s", r.URL.Path)
			http.NotFound(w, r)
		}
	})))

	// Comment endpoints
	http.HandleFunc("/api/group/comments", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodPost {
			var comment struct {
				PostID  int    `json:"post_id"`
				Content string `json:"content"`
			}
			if err := json.NewDecoder(r.Body).Decode(&comment); err != nil {
				http.Error(w, err.Error(), http.StatusBadRequest)
				return
			}

			// Get user ID from session cookie
			cookie, err := r.Cookie("session_id")
			if err != nil {
				http.Error(w, "Unauthorized", http.StatusUnauthorized)
				return
			}

			// Get user ID from session
			var userID int
			err = database.QueryRow("SELECT user_id FROM sessions WHERE session_id = ?", cookie.Value).Scan(&userID)
			if err != nil {
				http.Error(w, "Unauthorized", http.StatusUnauthorized)
				return
			}

			// Insert comment
			result, err := database.Exec(`
				INSERT INTO group_comments (post_id, user_id, content, created_at)
				VALUES (?, ?, ?, CURRENT_TIMESTAMP)
			`, comment.PostID, userID, comment.Content)
			if err != nil {
				http.Error(w, "Error creating comment", http.StatusInternalServerError)
				return
			}

			// Get the inserted comment ID
			commentID, _ := result.LastInsertId()

			// Get the comment details including user nickname
			var newComment struct {
				CommentID  int    `json:"comment_id"`
				Content    string `json:"content"`
				CreatedAt string `json:"created_at"`
				Nickname   string `json:"nickname"`
			}
			err = database.QueryRow(`
				SELECT c.comment_id, c.content, c.created_at, u.nickname
				FROM group_comments c
				JOIN users u ON c.user_id = u.user_id
				WHERE c.comment_id = ?
			`, commentID).Scan(&newComment.CommentID, &newComment.Content, &newComment.CreatedAt, &newComment.Nickname)
			if err != nil {
				http.Error(w, "Error fetching comment details", http.StatusInternalServerError)
				return
			}

			w.Header().Set("Content-Type", "application/json")
			json.NewEncoder(w).Encode(newComment)
		}
	})))

	http.HandleFunc("/api/group/comments/", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}

		// Extract post ID from URL path
		postID := strings.TrimPrefix(r.URL.Path, "/api/group/comments/")
		if postID == "" {
			http.Error(w, "Post ID is required", http.StatusBadRequest)
			return
		}

		// Get comments for the post
		rows, err := database.Query(`
			SELECT c.comment_id, c.content, c.created_at, u.nickname
			FROM group_comments c
			JOIN users u ON c.user_id = u.user_id
			WHERE c.post_id = ?
			ORDER BY c.created_at ASC
		`, postID)
		if err != nil {
			http.Error(w, "Error fetching comments", http.StatusInternalServerError)
			return
		}
		defer rows.Close()

		var comments []map[string]interface{}
		for rows.Next() {
			var comment struct {
				CommentID  int
				Content    string
				CreatedAt string
				Nickname   string
			}
			if err := rows.Scan(&comment.CommentID, &comment.Content, &comment.CreatedAt, &comment.Nickname); err != nil {
				http.Error(w, "Error scanning comments", http.StatusInternalServerError)
				return
			}
			comments = append(comments, map[string]interface{}{
				"comment_id":  comment.CommentID,
				"content":    comment.Content,
				"created_at": comment.CreatedAt,
				"nickname":   comment.Nickname,
			})
		}

		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(comments)
	})))

	fmt.Println("Server is running on http://localhost:8080")
	if err := http.ListenAndServe(":8080", nil); err != nil {
		log.Fatal(err)
	}
}

func ServeMainPage(w http.ResponseWriter, r *http.Request) {
	http.ServeFile(w, r, "temp/index.html")
}

func corsHandler(handler http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "http://localhost:3000")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization, Cookie")
		w.Header().Set("Access-Control-Allow-Credentials", "true")

		if r.Method == "OPTIONS" {
			w.WriteHeader(http.StatusOK)
			return
		}

		handler(w, r)
	}
}

func logRequest(handler http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		log.Printf("%s %s", r.Method, r.URL.Path)
		handler(w, r)
	}
}
