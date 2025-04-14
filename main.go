package main

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"forum/functions"
	"forum/backend/pkg/db/sqlite"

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

	// Run database migrations
	migrationsDir := filepath.Join("backend", "pkg", "db", "migrations", "sqlite")
	err = sqlite.RunMigrations(database, migrationsDir)
	if err != nil {
		log.Fatalf("Error running migrations: %v", err)
	}

	// Check if status column exists in users table, add it if not
	// This is done separately because SQLite doesn't support IF NOT EXISTS in ALTER TABLE
	err = addStatusColumnIfNotExists(database)
	if err != nil {
		log.Printf("Error adding status column: %v", err)
	}

	// Initialize scheduled syncing of follow requests to notifications
	forum.ScheduleSyncFollowRequestsToNotifications(database)
	log.Println("Initialized scheduled syncing of follow requests to notifications")

	// Set up periodic cleanup of expired sessions
	go func() {
		for {
			// Run cleanup immediately on startup
			err := forum.CleanupExpiredSessions(database)
			if err != nil {
				log.Printf("Error cleaning up expired sessions: %v", err)
			}

			// Run cleanup every hour
			time.Sleep(1 * time.Hour)
		}
	}()

	// Start the user status monitor to keep online status in sync with active sessions
	forum.StartUserStatusMonitor(database)
	// Run an initial update to set correct statuses
	forum.UpdateUserStatuses(database)

	logFile, err := os.OpenFile("log.txt", os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0o644)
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

	http.HandleFunc("/api/check-email", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.CheckEmailExists(w, r, database)
	})))

	http.HandleFunc("/api/check-nickname", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.CheckNicknameExists(w, r, database)
	})))

	http.HandleFunc("/api/login", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.HandleLogin(w, r, database)
	})))

	http.HandleFunc("/api/session", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.CheckSession(w, r, database)
	})))

	http.HandleFunc("/api/logout", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.HandleLogout(w, r, database)
	})))

	http.HandleFunc("/api/posts", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.GetPosts(w, r, database)
	})))

	http.HandleFunc("/api/user/posts", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.GetUserPosts(w, r, database)
	})))

	http.HandleFunc("/api/user/liked-posts", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.GetLikedPosts(w, r, database)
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

	http.HandleFunc("/ws/chat", func(w http.ResponseWriter, r *http.Request) {
		forum.HandleWebSocket(w, r, database)
	})

	http.HandleFunc("/ws/profile", func(w http.ResponseWriter, r *http.Request) {
		forum.HandleProfileWebSocket(w, r, database)
	})

	http.HandleFunc("/api/notifications", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.GetNotifications(w, r, database)
	})))

	http.HandleFunc("/api/notifications/read", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.MarkNotificationAsRead(w, r, database)
	})))

	http.HandleFunc("/api/notifications/delete", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.DeleteNotification(w, r, database)
	})))

	http.HandleFunc("/api/notifications/clear-by-sender", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.ClearNotificationsBySender(w, r, database)
	})))

	http.HandleFunc("/api/notifications/sync-follow-requests", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.SyncFollowRequestsHandler(w, r, database)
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

	http.HandleFunc("/api/user/offline", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.HandleSetUserOffline(w, r, database)
	})))

	http.HandleFunc("/api/messages/send", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.HandleSendMessage(w, r, database)
	})))

	http.HandleFunc("/api/messages", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.HandleGetMessages(w, r, database)
	})))

	http.HandleFunc("/api/messages/can-message", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.CanMessageHandler(w, r, database)
	})))

	http.HandleFunc("/api/follow", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.HandleFollow(w, r, database)
	})))

	http.HandleFunc("/api/follow/request", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.HandleFollowRequest(w, r, database)
	})))

	http.HandleFunc("/api/follow/accept", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.HandleAcceptFollowRequest(w, r, database)
	})))

	http.HandleFunc("/api/follow/reject", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.HandleRejectFollowRequest(w, r, database)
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

	http.HandleFunc("/api/follow-requests/cancel", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.CancelFollowRequest(w, r, database)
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

	// Add endpoint for deleting a group
	http.HandleFunc("/api/groups/delete", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.DeleteGroup(w, r, database)
	})))

	// Add endpoint for kicking a member from a group
	http.HandleFunc("/api/groups/kick-member", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.KickGroupMember(w, r, database)
	})))

	http.HandleFunc("/api/groups/", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		path := strings.TrimPrefix(r.URL.Path, "/api/groups/")
		parts := strings.Split(path, "/")

		if len(parts) >= 2 && parts[1] == "members" {
			forum.GetGroupMembers(w, r, database)
			return
		}

		// Handle group details request (single group by ID)
		if len(parts) == 1 && parts[0] != "" {
			// This is a request for a specific group by ID
			forum.GetGroupDetails(w, r, database)
			return
		}

		// Handle other group-specific routes here if needed
		http.NotFound(w, r)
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

	// Add endpoint for leaving a group
	http.HandleFunc("/api/groups/leave", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.LeaveGroup(w, r, database)
	})))

	// Group post routes
	http.HandleFunc("/api/groups/posts/create", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.CreateGroupPost(w, r, database)
	})))

	http.HandleFunc("/api/groups/posts/react", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.HandleGroupPostReaction(w, r, database)
	})))

	http.HandleFunc("/api/groups/posts", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.GetGroupPosts(w, r, database)
	})))

	// Group comments routes - simplified
	http.HandleFunc("/api/groups/comments/create", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.CreateGroupComment(w, r, database)
	})))

	http.HandleFunc("/api/groups/comments/react", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.HandleGroupCommentReaction(w, r, database)
	})))

	http.HandleFunc("/api/groups/comments/", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		// Extract post ID from the URL
		postId := strings.TrimPrefix(r.URL.Path, "/api/groups/comments/")
		if postId != "" {
			q := r.URL.Query()
			q.Set("postId", postId)
			r.URL.RawQuery = q.Encode()
		}
		forum.GetGroupComments(w, r, database)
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

func enableCors(w *http.ResponseWriter) {
	(*w).Header().Set("Access-Control-Allow-Origin", "*")
}

// addStatusColumnIfNotExists checks if the status column exists in the users table
// and adds it if it doesn't exist
func addStatusColumnIfNotExists(db *sql.DB) error {
	// Check if status column exists
	var hasStatusColumn bool
	rows, err := db.Query("PRAGMA table_info(users)")
	if err != nil {
		return fmt.Errorf("error checking table info: %v", err)
	}
	defer rows.Close()

	for rows.Next() {
		var cid int
		var name string
		var dataType string
		var notNull int
		var dfltValue interface{}
		var pk int

		if err := rows.Scan(&cid, &name, &dataType, &notNull, &dfltValue, &pk); err != nil {
			return fmt.Errorf("error scanning column info: %v", err)
		}

		if name == "status" {
			hasStatusColumn = true
			break
		}
	}

	// Add status column if it doesn't exist
	if !hasStatusColumn {
		log.Println("Adding status column to users table")
		_, err := db.Exec("ALTER TABLE users ADD COLUMN status TEXT DEFAULT 'offline'")
		if err != nil {
			return fmt.Errorf("error adding status column: %v", err)
		}
		log.Println("Status column added successfully")
	} else {
		log.Println("Status column already exists")
	}

	return nil
}
