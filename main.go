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

	http.HandleFunc("/api/posts/create", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.CreatePost(w, r, database)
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

	http.HandleFunc("/api/notifications/mark-read", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.MarkNotificationAsRead(w, r, database)
	})))

	http.HandleFunc("/api/user", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		session, err := forum.GetSession(r, database)
		if err != nil {
			http.Error(w, "Unauthorized", http.StatusUnauthorized)
			return
		}
		json.NewEncoder(w).Encode(session)
	})))

	http.HandleFunc("/api/user/online", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.SetUserOnline(w, r, database)
	})))

	http.HandleFunc("/api/messages/send", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.HandleSendMessage(w, r, database)
	})))

	http.HandleFunc("/api/messages", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.GetMessages(w, r, database)
	})))

	http.HandleFunc("/api/messages/recent", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.GetRecentMessages(w, r, database)
	})))

	http.HandleFunc("/api/messages/unread", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.GetUnreadMessages(w, r, database)
	})))

	http.HandleFunc("/api/follow", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.HandleFollow(w, r, database)
	})))

	http.HandleFunc("/api/unfollow", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.HandleUnfollow(w, r, database)
	})))

	http.HandleFunc("/api/followers", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.GetFollowers(w, r, database)
	})))

	http.HandleFunc("/api/following", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.GetFollowing(w, r, database)
	})))

	http.HandleFunc("/api/follow/accept", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.AcceptFollowRequest(w, r, database)
	})))

	http.HandleFunc("/api/follow/reject", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.RejectFollowRequest(w, r, database)
	})))

	http.HandleFunc("/api/profile/visibility", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.GetProfileVisibility(w, r, database)
	})))

	http.HandleFunc("/api/user/update-profile", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.UpdateProfile(w, r, database)
	})))

	http.HandleFunc("/api/user/profile", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.GetUserProfile(w, r, database)
	})))

	http.HandleFunc("/api/users/search", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.SearchUsers(w, r, database)
	})))

	http.HandleFunc("/api/follow-notifications", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.GetFollowNotifications(w, r, database)
	})))

	http.HandleFunc("/api/groups", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == "OPTIONS" {
			w.Header().Set("Access-Control-Allow-Origin", "http://localhost:3000")
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
			w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
			w.Header().Set("Access-Control-Allow-Credentials", "true")
			w.WriteHeader(http.StatusOK)
			return
		}
		forum.GetGroups(w, r, database)
	})))

	http.HandleFunc("/api/groups/create", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.CreateGroup(w, r, database)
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

	// Group members endpoint
	http.HandleFunc("/api/groups/", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		if strings.Contains(r.URL.Path, "/members") {
			forum.GetGroupMembers(w, r, database)
			return
		}
	})))

	http.HandleFunc("/api/userlist", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		users, err := forum.GetAllUsersStatus(database)
		if err != nil {
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success": false,
				"error":   "Failed to fetch user list",
			})
			return
		}
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": true,
			"users":   users,
		})
	})))

	http.HandleFunc("/api/follow-request", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.HandleFollowRequest(w, r, database)
	})))

	http.HandleFunc("/api/accept-follow-request", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.HandleAcceptFollowRequest(w, r, database)
	})))

	http.HandleFunc("/api/unfollow", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.HandleUnfollow(w, r, database)
	})))

	http.HandleFunc("/api/follow-status", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.HandleCheckFollow(w, r, database)
	})))

	http.HandleFunc("/api/reject-follow-request", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.HandleRejectFollowRequest(w, r, database)
	})))

	http.HandleFunc("/api/user/followers", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.GetFollowersList(w, r, database)
	})))

	http.HandleFunc("/api/user/following", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.GetFollowingList(w, r, database)
	})))

	http.HandleFunc("/api/user/profile-visibility", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.UpdateProfileVisibility(w, r, database)
	})))

	http.HandleFunc("/api/user/get-profile-visibility", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.GetProfileVisibility(w, r, database)
	})))

	http.HandleFunc("/api/user/update-profile", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.UpdateProfile(w, r, database)
	})))

	http.HandleFunc("/api/user/profile", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.GetUserProfile(w, r, database)
	})))

	http.HandleFunc("/api/users/search", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.SearchUsers(w, r, database)
	})))

	http.HandleFunc("/api/follow-notifications", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.GetFollowNotifications(w, r, database)
	})))

	http.HandleFunc("/api/groups/create", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.CreateGroup(w, r, database)
	})))

	// Add endpoint to get all groups
	http.HandleFunc("/api/groups", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.GetGroups(w, r, database)
	})))

	// Endpoint to create a group invitation
	http.HandleFunc("/api/groups/invite", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.InviteToGroup(w, r, database)
	})))

	// Endpoint to accept a group invitation
	http.HandleFunc("/api/groups/invite/accept", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.AcceptGroupInvite(w, r, database)
	})))

	// Endpoint to request to join a group
	http.HandleFunc("/api/groups/request", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.RequestToJoinGroup(w, r, database)
	})))

	// Endpoint to accept a join request to a group (for group creator)
	http.HandleFunc("/api/groups/request/accept", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.AcceptJoinRequest(w, r, database)
	})))

	http.HandleFunc("/api/groups/invite/reject", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.RejectGroupInvite(w, r, database)
	})))

	http.HandleFunc("/api/groups/request/reject", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.RejectJoinRequest(w, r, database)
	})))

	http.HandleFunc("/api/groups/posts/create", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.CreateGroupPost(w, r, database)
	})))

	http.HandleFunc("/api/groups/posts", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.GetGroupPosts(w, r, database)
	})))

	http.HandleFunc("/api/groups/comments/create", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.CreateGroupComment(w, r, database)
	})))

	http.HandleFunc("/api/groups/comments", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.GetGroupComments(w, r, database)
	})))

	http.HandleFunc("/api/groups/events/create", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.CreateGroupEvent(w, r, database)
	})))

	http.HandleFunc("/api/groups/events/respond", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.RespondToEvent(w, r, database)
	})))

	http.HandleFunc("/api/groups/events", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		forum.GetGroupEvents(w, r, database)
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
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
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
