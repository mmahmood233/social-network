package forum

import (
	"database/sql"
	"encoding/json"
	// "fmt"
	"log"
	"net/http"
	// "os"
	"strings"
)

// SetupRoutes configures all HTTP routes for the application
func SetupRoutes(database *sql.DB) {
	// Serve static files
	http.Handle("/main.css", http.FileServer(http.Dir("temp")))

	// Serve avatar files from uploads directory
	http.Handle("/uploads/", http.StripPrefix("/uploads/", http.FileServer(http.Dir("./uploads"))))

	// Main page handler
	http.HandleFunc("/", ServeMainPage)

	// API Routes
	http.HandleFunc("/api/register", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		HandleReg(w, r, database)
	})))

	http.HandleFunc("/api/check-email", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		CheckEmailExists(w, r, database)
	})))

	http.HandleFunc("/api/check-nickname", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		CheckNicknameExists(w, r, database)
	})))

	http.HandleFunc("/api/login", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		HandleLogin(w, r, database)
	})))

	http.HandleFunc("/api/session", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		CheckSession(w, r, database)
	})))

	http.HandleFunc("/api/logout", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		HandleLogout(w, r, database)
	})))

	http.HandleFunc("/api/posts", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		GetPosts(w, r, database)
	})))

	http.HandleFunc("/api/user/posts", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		GetUserPosts(w, r, database)
	})))

	http.HandleFunc("/api/posts/user/", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		userId := strings.TrimPrefix(r.URL.Path, "/api/posts/user/")
		q := r.URL.Query()
		q.Set("userId", userId)
		r.URL.RawQuery = q.Encode()
		GetUserPosts(w, r, database)
	})))

	http.HandleFunc("/api/posts/liked/", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		userId := strings.TrimPrefix(r.URL.Path, "/api/posts/liked/")
		q := r.URL.Query()
		q.Set("userId", userId)
		r.URL.RawQuery = q.Encode()
		HandleLikePost(w, r, database)
	})))

	http.HandleFunc("/api/posts/create", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		CreatePost(w, r, database)
	})))

	http.HandleFunc("/api/posts/upload-image", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		HandlePostImageUpload(w, r, database)
	})))

	http.HandleFunc("/api/comments", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		GetComments(w, r, database)
	})))

	http.HandleFunc("/api/comments/create", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		err := CreateComment(w, r, database)
		if err != nil {
			log.Printf("Error creating comment: %v", err)
		}
	})))

	http.HandleFunc("/api/feedback", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		FeedbackHandler(w, r, database)
	})))

	http.HandleFunc("/api/posts/like", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		HandleLikePost(w, r, database)
	})))

	http.HandleFunc("/api/posts/dislike", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		HandleDislikePost(w, r, database)
	})))

	http.HandleFunc("/api/comments/like", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		HandleLikeComment(w, r, database)
	})))

	http.HandleFunc("/api/comments/dislike", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		HandleDislikeComment(w, r, database)
	})))

	http.HandleFunc("/ws", func(w http.ResponseWriter, r *http.Request) {
		HandleWebSocket(w, r, database)
	})

	http.HandleFunc("/ws/chat", func(w http.ResponseWriter, r *http.Request) {
		HandleWebSocket(w, r, database)
	})

	http.HandleFunc("/ws/profile", func(w http.ResponseWriter, r *http.Request) {
		HandleProfileWebSocket(w, r, database)
	})

	http.HandleFunc("/api/notifications", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		GetNotifications(w, r, database)
	})))

	http.HandleFunc("/api/notifications/read", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		MarkNotificationAsRead(w, r, database)
	})))

	http.HandleFunc("/api/notifications/delete", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		DeleteNotification(w, r, database)
	})))

	http.HandleFunc("/api/notifications/clear-by-sender", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		ClearNotificationsBySender(w, r, database)
	})))

	http.HandleFunc("/api/notifications/sync-follow-requests", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		SyncFollowRequestsHandler(w, r, database)
	})))

	http.HandleFunc("/api/user", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		session, err := GetSession(r, database)
		if err != nil {
			http.Error(w, "Unauthorized", http.StatusUnauthorized)
			return
		}
		json.NewEncoder(w).Encode(map[string]interface{}{
			"userId": session.UserID,
		})
	})))

	http.HandleFunc("/api/user/online", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		HandleSetUserOnline(w, r, database)
	})))

	http.HandleFunc("/api/user/offline", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		HandleSetUserOffline(w, r, database)
	})))

	http.HandleFunc("/api/messages/send", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		HandleSendMessage(w, r, database)
	})))

	http.HandleFunc("/api/messages", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		HandleGetMessages(w, r, database)
	})))

	http.HandleFunc("/api/messages/can-message", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		CanMessageHandler(w, r, database)
	})))

	http.HandleFunc("/api/follow", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		HandleFollow(w, r, database)
	})))

	http.HandleFunc("/api/follow/request", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		HandleFollowRequest(w, r, database)
	})))

	http.HandleFunc("/api/follow/accept", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		HandleAcceptFollowRequest(w, r, database)
	})))

	http.HandleFunc("/api/follow/reject", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		HandleRejectFollowRequest(w, r, database)
	})))

	http.HandleFunc("/api/unfollow", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		HandleUnfollow(w, r, database)
	})))

	http.HandleFunc("/api/follow/status", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		GetFollowStatus(w, r, database)
	})))

	http.HandleFunc("/api/follow-requests", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		GetFollowRequests(w, r, database)
	})))

	http.HandleFunc("/api/follow-requests/cancel", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		CancelFollowRequest(w, r, database)
	})))

	http.HandleFunc("/api/follow-request/", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		// Extract action from URL path
		action := strings.TrimPrefix(r.URL.Path, "/api/follow-request/")
		if action != "accept" && action != "reject" {
			http.Error(w, "Invalid action", http.StatusBadRequest)
			return
		}
		HandleFollowRequestResponse(w, r, database)
	})))

	http.HandleFunc("/api/followers", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		GetUserFollowers(w, r, database)
	})))

	http.HandleFunc("/api/following", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		GetFollowing(w, r, database)
	})))

	http.HandleFunc("/api/profile/visibility", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		GetProfileVisibility(w, r, database)
	})))

	http.HandleFunc("/api/userlist", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		GetUserList(w, r, database)
	})))

	http.HandleFunc("/api/users/", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasSuffix(r.URL.Path, "/followers") {
			username := strings.TrimSuffix(strings.TrimPrefix(r.URL.Path, "/api/users/"), "/followers")
			r.URL.Query().Set("username", username)
			GetUserFollowers(w, r, database)
			return
		}
		// Handle other user routes...
	})))

	http.HandleFunc("/api/profile", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == "GET" {
			GetUserProfile(w, r, database)
		} else if r.Method == "PUT" {
			UpdateProfile(w, r, database)
		}
	})))

	http.HandleFunc("/api/user/profile", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		GetUserProfile(w, r, database)
	})))

	http.HandleFunc("/api/user/update-profile", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		UpdateProfile(w, r, database)
	})))

	http.HandleFunc("/api/users/search", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		SearchUsers(w, r, database)
	})))

	http.HandleFunc("/api/group/events", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		GetGroupEvents(w, r, database)
	})))

	http.HandleFunc("/api/group/events/create", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		CreateGroupEvent(w, r, database)
	})))

	http.HandleFunc("/api/group/events/respond", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		RespondToEvent(w, r, database)
	})))

	// Group routes
	http.HandleFunc("/api/groups", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodPost {
			CreateGroup(w, r, database)
			return
		}
		GetGroups(w, r, database)
	})))

	// Add endpoint for deleting a group
	http.HandleFunc("/api/groups/delete", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		DeleteGroup(w, r, database)
	})))

	// Add endpoint for kicking a member from a group
	http.HandleFunc("/api/groups/kick-member", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		KickGroupMember(w, r, database)
	})))

	http.HandleFunc("/api/groups/", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		path := strings.TrimPrefix(r.URL.Path, "/api/groups/")
		parts := strings.Split(path, "/")

		if len(parts) >= 2 && parts[1] == "members" {
			GetGroupMembers(w, r, database)
			return
		}

		// Handle group details request (single group by ID)
		if len(parts) == 1 && parts[0] != "" {
			// This is a request for a specific group by ID
			GetGroupDetails(w, r, database)
			return
		}

		// Handle other group-specific routes here if needed
		http.NotFound(w, r)
	})))

	http.HandleFunc("/api/groups/join", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		RequestToJoinGroup(w, r, database)
	})))

	http.HandleFunc("/api/groups/requests", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodGet {
			GetGroupJoinRequests(w, r, database)
			return
		}
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
	})))

	http.HandleFunc("/api/groups/requests/accept", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		AcceptJoinRequest(w, r, database)
	})))

	http.HandleFunc("/api/groups/requests/reject", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		RejectJoinRequest(w, r, database)
	})))

	http.HandleFunc("/api/groups/invite", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		InviteToGroup(w, r, database)
	})))

	http.HandleFunc("/api/groups/invitations", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		GetUserInvitations(w, r, database)
	})))

	http.HandleFunc("/api/groups/invitations/respond", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		RespondToInvitation(w, r, database)
	})))

	// Add endpoint for leaving a group
	http.HandleFunc("/api/groups/leave", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		LeaveGroup(w, r, database)
	})))

	// Group post routes
	http.HandleFunc("/api/groups/posts/create", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		CreateGroupPost(w, r, database)
	})))

	http.HandleFunc("/api/groups/posts/react", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		HandleGroupPostReaction(w, r, database)
	})))

	http.HandleFunc("/api/groups/posts", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		GetGroupPosts(w, r, database)
	})))

	// Group comments routes - simplified
	http.HandleFunc("/api/groups/comments/create", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		CreateGroupComment(w, r, database)
	})))

	http.HandleFunc("/api/groups/comments/react", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		HandleGroupCommentReaction(w, r, database)
	})))

	http.HandleFunc("/api/groups/comments/", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		// Extract post ID from the URL
		postId := strings.TrimPrefix(r.URL.Path, "/api/groups/comments/")
		if postId != "" {
			q := r.URL.Query()
			q.Set("postId", postId)
			r.URL.RawQuery = q.Encode()
		}
		GetGroupComments(w, r, database)
	})))

	// Group events routes
	http.HandleFunc("/api/groups/events/create", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		CreateGroupEvent(w, r, database)
	})))

	http.HandleFunc("/api/groups/events/respond", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		RespondToEvent(w, r, database)
	})))

	http.HandleFunc("/api/groups/events", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		GetGroupEvents(w, r, database)
	})))

	// Group chat endpoints
	http.HandleFunc("/api/chat/group/", logRequest(corsHandler(func(w http.ResponseWriter, r *http.Request) {
		log.Printf("Group chat request received: %s %s", r.Method, r.URL.Path)

		// Extract group ID and check if it's a messages endpoint
		pathParts := strings.Split(strings.TrimPrefix(r.URL.Path, "/api/chat/group/"), "/")
		log.Printf("Path parts after trim: %v", pathParts)

		if len(pathParts) >= 2 && pathParts[1] == "messages" {
			if r.Method == "GET" {
				GetGroupMessages(w, r, database)
			} else if r.Method == "POST" {
				SendGroupMessage(w, r, database)
			} else {
				w.WriteHeader(http.StatusMethodNotAllowed)
			}
		} else {
			log.Printf("Invalid group chat path: %s", r.URL.Path)
			http.NotFound(w, r)
		}
	})))
}

// ServeMainPage serves the main HTML page
func ServeMainPage(w http.ResponseWriter, r *http.Request) {
	http.ServeFile(w, r, "temp/index.html")
}

// corsHandler adds CORS headers to responses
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

// logRequest logs HTTP requests
func logRequest(handler http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		log.Printf("%s %s", r.Method, r.URL.Path)
		handler(w, r)
	}
}

// enableCors adds CORS headers to a response writer
func enableCors(w *http.ResponseWriter) {
	(*w).Header().Set("Access-Control-Allow-Origin", "*")
}