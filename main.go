package main

import (
	"database/sql"
	"encoding/json"
	"fmt"
	forum "forum/functions"
	"log"
	"net/http"
	"os"
	"strings"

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

	// Create a new mux for API routes
	apiMux := http.NewServeMux()

	// API Routes
	apiMux.HandleFunc("/api/register", func(w http.ResponseWriter, r *http.Request) {
		forum.HandleReg(w, r, database)
	})

	apiMux.HandleFunc("/api/login", func(w http.ResponseWriter, r *http.Request) {
		forum.HandleLogin(w, r, database)
	})

	apiMux.HandleFunc("/api/session", func(w http.ResponseWriter, r *http.Request) {
		forum.CheckSession(w, r, database)
	})

	apiMux.HandleFunc("/api/logout", func(w http.ResponseWriter, r *http.Request) {
		forum.Logout(w, r, database)
	})

	apiMux.HandleFunc("/api/posts", func(w http.ResponseWriter, r *http.Request) {
		forum.GetPosts(w, r, database)
	})

	apiMux.HandleFunc("/api/posts/create", func(w http.ResponseWriter, r *http.Request) {
		forum.CreatePost(w, r, database)
	})

	apiMux.HandleFunc("/api/comments", func(w http.ResponseWriter, r *http.Request) {
		forum.GetComments(w, r, database)
	})

	apiMux.HandleFunc("/api/comments/create", func(w http.ResponseWriter, r *http.Request) {
		err := forum.CreateComment(w, r, database)
		if err != nil {
			log.Printf("Error creating comment: %v", err)
		}
	})

	apiMux.HandleFunc("/api/feedback", func(w http.ResponseWriter, r *http.Request) {
		forum.FeedbackHandler(w, r, database)
	})

	apiMux.HandleFunc("/api/posts/like", func(w http.ResponseWriter, r *http.Request) {
		forum.HandleLikePost(w, r, database)
	})

	apiMux.HandleFunc("/api/posts/dislike", func(w http.ResponseWriter, r *http.Request) {
		forum.HandleDislikePost(w, r, database)
	})

	apiMux.HandleFunc("/api/comments/like", func(w http.ResponseWriter, r *http.Request) {
		forum.HandleLikeComment(w, r, database)
	})

	apiMux.HandleFunc("/api/comments/dislike", func(w http.ResponseWriter, r *http.Request) {
		forum.HandleDislikeComment(w, r, database)
	})

	apiMux.HandleFunc("/api/ws", func(w http.ResponseWriter, r *http.Request) {
		forum.HandleWebSocket(w, r, database)
	})

	apiMux.HandleFunc("/api/notifications", func(w http.ResponseWriter, r *http.Request) {
		forum.GetNotifications(w, r, database)
	})

	apiMux.HandleFunc("/api/notifications/mark-read", func(w http.ResponseWriter, r *http.Request) {
		forum.MarkNotificationAsRead(w, r, database)
	})

	apiMux.HandleFunc("/api/user", func(w http.ResponseWriter, r *http.Request) {
		session, err := forum.GetSession(r, database)
		if err != nil {
			http.Error(w, "Unauthorized", http.StatusUnauthorized)
			return
		}
		json.NewEncoder(w).Encode(map[string]interface{}{
			"userId": session.UserID,
		})
	})))


	apiMux.HandleFunc("/api/user/online", func(w http.ResponseWriter, r *http.Request) {
		forum.HandleSetUserOnline(w, r, database)
	})

	apiMux.HandleFunc("/api/messages/send", func(w http.ResponseWriter, r *http.Request) {
		forum.HandleSendMessage(w, r, database)
	})

	apiMux.HandleFunc("/api/messages", func(w http.ResponseWriter, r *http.Request) {
		forum.GetMessages(w, r, database)
	})

	apiMux.HandleFunc("/api/follow", func(w http.ResponseWriter, r *http.Request) {
		forum.HandleFollowRequest(w, r, database)
	})

	apiMux.HandleFunc("/api/unfollow", func(w http.ResponseWriter, r *http.Request) {
		forum.HandleUnfollow(w, r, database)
	})

	apiMux.HandleFunc("/api/followers", func(w http.ResponseWriter, r *http.Request) {
		forum.GetFollowersList(w, r, database)
	})

	apiMux.HandleFunc("/api/following", func(w http.ResponseWriter, r *http.Request) {
		forum.GetFollowingList(w, r, database)
	})

	apiMux.HandleFunc("/api/follow/accept", func(w http.ResponseWriter, r *http.Request) {
		forum.HandleAcceptFollowRequest(w, r, database)
	})

	apiMux.HandleFunc("/api/follow/reject", func(w http.ResponseWriter, r *http.Request) {
		forum.HandleRejectFollowRequest(w, r, database)
	})

	apiMux.HandleFunc("/api/profile/visibility", func(w http.ResponseWriter, r *http.Request) {
		forum.GetProfileVisibility(w, r, database)
	})

	apiMux.HandleFunc("/api/user/update-profile", func(w http.ResponseWriter, r *http.Request) {
		forum.UpdateProfile(w, r, database)
	})

	apiMux.HandleFunc("/api/user/profile", func(w http.ResponseWriter, r *http.Request) {
		forum.GetUserProfile(w, r, database)
	})

	apiMux.HandleFunc("/api/users/search", func(w http.ResponseWriter, r *http.Request) {
		forum.SearchUsers(w, r, database)
	})

	apiMux.HandleFunc("/api/follow-notifications", func(w http.ResponseWriter, r *http.Request) {
		forum.GetFollowNotifications(w, r, database)
	})

	apiMux.HandleFunc("/api/groups", func(w http.ResponseWriter, r *http.Request) {
		if r.Method == "OPTIONS" {
			w.Header().Set("Access-Control-Allow-Origin", "http://localhost:3000")
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
			w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
			w.Header().Set("Access-Control-Allow-Credentials", "true")
			w.WriteHeader(http.StatusOK)
			return
		}
		forum.GetGroups(w, r, database)
	})

	apiMux.HandleFunc("/api/groups/create", func(w http.ResponseWriter, r *http.Request) {
		forum.CreateGroup(w, r, database)
	})

	apiMux.HandleFunc("/api/groups/invite", func(w http.ResponseWriter, r *http.Request) {
		forum.InviteToGroup(w, r, database)
	})

	apiMux.HandleFunc("/api/groups/invitations", func(w http.ResponseWriter, r *http.Request) {
		forum.GetUserInvitations(w, r, database)
	})

	apiMux.HandleFunc("/api/groups/invitations/respond", func(w http.ResponseWriter, r *http.Request) {
		forum.RespondToInvitation(w, r, database)
	})

	// Group members endpoint
	apiMux.HandleFunc("/api/groups/", func(w http.ResponseWriter, r *http.Request) {
		if strings.Contains(r.URL.Path, "/members") {
			forum.GetGroupMembers(w, r, database)
			return
		}
	})

	apiMux.HandleFunc("/api/groups/{id}/members", func(w http.ResponseWriter, r *http.Request) {
		forum.GetGroupMembers(w, r, database)
	})

	apiMux.HandleFunc("/api/groups/{id}/members/{memberId}", func(w http.ResponseWriter, r *http.Request) {
		forum.RemoveGroupMember(w, r, database)
	})

	apiMux.HandleFunc("/api/groups/invite/accept", func(w http.ResponseWriter, r *http.Request) {
		forum.AcceptGroupInvite(w, r, database)
	})

	apiMux.HandleFunc("/api/groups/join/request", func(w http.ResponseWriter, r *http.Request) {
		forum.RequestToJoinGroup(w, r, database)
	})

	apiMux.HandleFunc("/api/groups/join/accept", func(w http.ResponseWriter, r *http.Request) {
		forum.AcceptJoinRequest(w, r, database)
	})

	apiMux.HandleFunc("/api/groups/invite/reject", func(w http.ResponseWriter, r *http.Request) {
		forum.RejectGroupInvite(w, r, database)
	})

	apiMux.HandleFunc("/api/groups/request/reject", func(w http.ResponseWriter, r *http.Request) {
		forum.RejectJoinRequest(w, r, database)
	})

	apiMux.HandleFunc("/api/groups/posts/create", func(w http.ResponseWriter, r *http.Request) {
		forum.CreateGroupPost(w, r, database)
	})

	apiMux.HandleFunc("/api/groups/posts", func(w http.ResponseWriter, r *http.Request) {
		forum.GetGroupPosts(w, r, database)
	})

	apiMux.HandleFunc("/api/groups/comments/create", func(w http.ResponseWriter, r *http.Request) {
		forum.CreateGroupComment(w, r, database)
	})

	apiMux.HandleFunc("/api/groups/comments", func(w http.ResponseWriter, r *http.Request) {
		forum.GetGroupComments(w, r, database)
	})

	apiMux.HandleFunc("/api/groups/events/create", func(w http.ResponseWriter, r *http.Request) {
		forum.CreateGroupEvent(w, r, database)
	})

	apiMux.HandleFunc("/api/groups/events/respond", func(w http.ResponseWriter, r *http.Request) {
		forum.RespondToEvent(w, r, database)
	})

	apiMux.HandleFunc("/api/groups/events", func(w http.ResponseWriter, r *http.Request) {
		forum.GetGroupEvents(w, r, database)
	})

	apiMux.HandleFunc("/api/userlist", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}

		rows, err := database.Query("SELECT user_id, nickname, firstname, lastname FROM users")
		if err != nil {
			log.Printf("Error querying users: %v", err)
			http.Error(w, "Internal server error", http.StatusInternalServerError)
			return
		}
		defer rows.Close()

		var users []map[string]interface{}
		for rows.Next() {
			var userId int
			var nickname, firstName, lastName string
			if err := rows.Scan(&userId, &nickname, &firstName, &lastName); err != nil {
				log.Printf("Error scanning user row: %v", err)
				continue
			}
			users = append(users, map[string]interface{}{
				"id":       userId,
				"username": nickname,
				"name":     firstName + " " + lastName,
			})
		}

		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": true,
			"users":   users,
		})
	})

	// Global CORS middleware
	globalMux := http.NewServeMux()
	globalMux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		// Set CORS headers for all responses
		w.Header().Set("Access-Control-Allow-Origin", "http://localhost:3000")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
		w.Header().Set("Access-Control-Allow-Credentials", "true")

		// Handle preflight requests
		if r.Method == "OPTIONS" {
			w.WriteHeader(http.StatusOK)
			return
		}

		// Forward the request to the API mux
		if strings.HasPrefix(r.URL.Path, "/api/") {
			apiMux.ServeHTTP(w, r)
			return
		}

		// Handle non-API routes
		if r.URL.Path == "/" {
			http.ServeFile(w, r, "temp/index.html")
		} else {
			http.NotFound(w, r)
		}
	})

	// Serve static files and uploads under the global mux
	globalMux.Handle("/main.css", http.FileServer(http.Dir("temp")))
	globalMux.Handle("/uploads/", http.StripPrefix("/uploads/", http.FileServer(http.Dir("./uploads"))))

	http.HandleFunc("/api/userlist", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.GetUserList(w, r, database)
	})))

	fmt.Println("Server is running on http://localhost:8080")
	if err := http.ListenAndServe(":8080", globalMux); err != nil {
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
