package forum

import (
	"database/sql"
	"encoding/json"
	"log"
	"net/http"
	"strings"
	"time"
)

func GetUserIDFromSession(r *http.Request, db *sql.DB) int {
	cookie, err := r.Cookie("session_id")
	if err != nil {
		log.Printf("No session cookie found: %v", err)
		return 0
	}

	var userID int
	err = db.QueryRow("SELECT user_id FROM sessions WHERE session_id = ? AND expires_at > CURRENT_TIMESTAMP", 
		cookie.Value).Scan(&userID)
	if err != nil {
		if err == sql.ErrNoRows {
			log.Printf("No valid session found for token: %s", cookie.Value)
		} else {
			log.Printf("Error querying session: %v", err)
		}
		return 0
	}

	return userID
}

func CreateGroup(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")
	if r.Method == "OPTIONS" {
		return
	}

	log.Printf("CreateGroup called with method: %s", r.Method)
	log.Printf("Request headers: %+v", r.Header)
	log.Printf("Request cookies: %+v", r.Cookies())

	// Ensure the request is a POST
	if r.Method != http.MethodPost {
		log.Printf("Method not allowed: %s", r.Method)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Method not allowed",
		})
		return
	}

	// Decode JSON payload
	var requestData struct {
		Title       string `json:"title"`
		Description string `json:"description"`
		Avatar      string `json:"avatar"`
	}
	err := json.NewDecoder(r.Body).Decode(&requestData)
	if err != nil {
		log.Printf("Error decoding request JSON: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Invalid request format",
			"details": err.Error(),
		})
		return
	}

	log.Printf("Received group data: %+v", requestData)

	// Get session to retrieve the user ID of the creator
	session, err := GetSession(r, db)
	if err != nil {
		log.Printf("Session validation error: %v", err)
		log.Printf("Cookies received: %v", r.Cookies())
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Unauthorized",
			"details": err.Error(),
		})
		return
	}

	log.Printf("Session found for user ID: %d", session.UserID)

	// First check if the database connection is working
	err = db.Ping()
	if err != nil {
		log.Printf("Database connection error: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Database connection error",
			"details": err.Error(),
		})
		return
	}

	// Create the group
	result, err := db.Exec(`
        INSERT INTO groups (title, description, creator_id, avatar, created_at)
        VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
    `, requestData.Title, requestData.Description, session.UserID, requestData.Avatar)
	if err != nil {
		log.Printf("Error inserting group into database: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to create group",
			"details": err.Error(),
		})
		return
	}

	// Get the ID of the newly created group
	groupID, err := result.LastInsertId()
	if err != nil {
		log.Printf("Error getting last insert ID: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to get group ID",
			"details": err.Error(),
		})
		return
	}

	// Add the creator as a member
	_, err = db.Exec(`
        INSERT INTO group_memberships (group_id, user_id, status)
        VALUES (?, ?, 'accepted')
    `, groupID, session.UserID)
	if err != nil {
		log.Printf("Error adding creator as member: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to add creator as member",
			"details": err.Error(),
		})
		return
	}

	log.Printf("Successfully created group with ID: %d", groupID)

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"data": map[string]interface{}{
			"groupId":     groupID,
			"title":       requestData.Title,
			"description": requestData.Description,
			"avatar":      requestData.Avatar,
			"creatorId":   session.UserID,
			"createdAt":   time.Now().Format(time.RFC3339),
		},
	})
}

func InviteToGroup(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")
	if r.Method == "OPTIONS" {
		return
	}

	var inviteData struct {
		GroupID      int    `json:"groupId"`
		InviteeEmail string `json:"inviteeEmail"`
	}

	if err := json.NewDecoder(r.Body).Decode(&inviteData); err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Invalid request data",
		})
		return
	}

	// Get inviter ID from session
	inviterID := GetUserIDFromSession(r, db)
	if inviterID == 0 {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "You must be logged in to invite members",
		})
		return
	}

	// Check if inviter is admin of the group
	var isAdmin bool
	err := db.QueryRow("SELECT EXISTS(SELECT 1 FROM group_memberships WHERE group_id = ? AND user_id = ? AND status = 'accepted')", 
		inviteData.GroupID, inviterID).Scan(&isAdmin)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to verify admin status",
		})
		return
	}
	if !isAdmin {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Only group admins can invite users",
		})
		return
	}

	// Get invitee ID from email
	var inviteeID int
	err = db.QueryRow("SELECT user_id FROM users WHERE email = ?", inviteData.InviteeEmail).Scan(&inviteeID)
	if err != nil {
		if err == sql.ErrNoRows {
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success": false,
				"error":   "User with this email not found",
			})
		} else {
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success": false,
				"error":   "Failed to find user",
			})
		}
		return
	}

	// Check if user is already a member
	var isMember bool
	err = db.QueryRow("SELECT EXISTS(SELECT 1 FROM group_memberships WHERE group_id = ? AND user_id = ?)", 
		inviteData.GroupID, inviteeID).Scan(&isMember)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to check membership status",
		})
		return
	}
	if isMember {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "User is already a member of this group",
		})
		return
	}

	// Check if invitation already exists
	var existingInvitation bool
	err = db.QueryRow(`
		SELECT EXISTS(
			SELECT 1 FROM group_invitations 
			WHERE group_id = ? AND invitee_id = ? AND status = 'pending'
		)`, inviteData.GroupID, inviteeID).Scan(&existingInvitation)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to check existing invitations",
		})
		return
	}
	if existingInvitation {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "An invitation is already pending for this user",
		})
		return
	}

	// Create invitation
	_, err = db.Exec(`
		INSERT INTO group_invitations (group_id, inviter_id, invitee_id, status, created_at)
		VALUES (?, ?, ?, 'pending', CURRENT_TIMESTAMP)`,
		inviteData.GroupID, inviterID, inviteeID)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to create invitation",
		})
		return
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"message": "Invitation sent successfully",
	})
}

func GetUserInvitations(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")
	if r.Method == "OPTIONS" {
		return
	}

	// Get user ID from session
	userID := GetUserIDFromSession(r, db)
	if userID == 0 {
		log.Printf("GetUserInvitations: No valid session found")
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	log.Printf("GetUserInvitations: Fetching invitations for user %d", userID)

	rows, err := db.Query(`
		SELECT 
			gi.invitation_id,
			gi.group_id,
			g.title as group_title,
			gi.inviter_id,
			u.nickname as inviter_nickname,
			gi.created_at
		FROM group_invitations gi
		JOIN groups g ON gi.group_id = g.group_id
		JOIN users u ON gi.inviter_id = u.user_id
		WHERE gi.invitee_id = ? AND gi.status = 'pending'`,
		userID)
	if err != nil {
		log.Printf("GetUserInvitations: Error querying invitations: %v", err)
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	defer rows.Close()

	var invitations []map[string]interface{}
	for rows.Next() {
		var inv struct {
			ID              int       `json:"id"`
			GroupID         int       `json:"groupId"`
			GroupTitle      string    `json:"groupTitle"`
			InviterID       int       `json:"inviterId"`
			InviterNickname string    `json:"inviterNickname"`
			CreatedAt       time.Time `json:"createdAt"`
		}
		if err := rows.Scan(&inv.ID, &inv.GroupID, &inv.GroupTitle, &inv.InviterID, 
			&inv.InviterNickname, &inv.CreatedAt); err != nil {
			log.Printf("GetUserInvitations: Error scanning row: %v", err)
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		invitations = append(invitations, map[string]interface{}{
			"id":              inv.ID,
			"groupId":         inv.GroupID,
			"groupTitle":      inv.GroupTitle,
			"inviterId":       inv.InviterID,
			"inviterNickname": inv.InviterNickname,
			"createdAt":       inv.CreatedAt,
		})
	}

	log.Printf("GetUserInvitations: Found %d invitations for user %d", len(invitations), userID)

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success":     true,
		"invitations": invitations,
	})
}

func RespondToInvitation(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")
	if r.Method == "OPTIONS" {
		return
	}

	var req struct {
		InvitationID int    `json:"invitationId"`
		Response     string `json:"response"` // "accept" or "reject"
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}

	// Get user ID from session
	userID := GetUserIDFromSession(r, db)
	if userID == 0 {
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	// Begin transaction
	tx, err := db.Begin()
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	defer tx.Rollback()

	// Get invitation details
	var groupID int
	err = tx.QueryRow(`
		SELECT group_id FROM group_invitations 
		WHERE invitation_id = ? AND invitee_id = ? AND status = 'pending'`,
		req.InvitationID, userID).Scan(&groupID)
	if err != nil {
		if err == sql.ErrNoRows {
			http.Error(w, "Invitation not found", http.StatusNotFound)
		} else {
			http.Error(w, err.Error(), http.StatusInternalServerError)
		}
		return
	}

	// Update invitation status
	status := "rejected"
	if req.Response == "accept" {
		status = "accepted"
		// Add user to group
		_, err = tx.Exec(`
			INSERT INTO group_memberships (group_id, user_id, status)
			VALUES (?, ?, 'accepted')`,
			groupID, userID)
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
	}

	// Update invitation status
	_, err = tx.Exec(`
		UPDATE group_invitations 
		SET status = ? 
		WHERE invitation_id = ?`,
		status, req.InvitationID)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	// Commit transaction
	if err := tx.Commit(); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	json.NewEncoder(w).Encode(map[string]bool{"success": true})
}

func AcceptGroupInvite(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")

    var requestData struct {
        GroupID  int `json:"groupId"`
        InviteeID int `json:"inviteeId"`
    }

    if err := json.NewDecoder(r.Body).Decode(&requestData); err != nil {
        log.Printf("Error decoding accept invite request: %v", err)
        http.Error(w, "Invalid request format", http.StatusBadRequest)
        return
    }

    log.Printf("User %d attempting to accept invitation to group %d", requestData.InviteeID, requestData.GroupID)

    // Check if there is a pending invitation for this user in the specified group
    var invitationExists bool
    err := db.QueryRow(`
        SELECT EXISTS(
            SELECT 1 FROM group_invitations 
            WHERE group_id = ? AND invitee_id = ? AND status = 'pending' AND type = 'invitation'
        )
    `, requestData.GroupID, requestData.InviteeID).Scan(&invitationExists)
    if err != nil || !invitationExists {
        log.Printf("No pending invitation found for user %d in group %d", requestData.InviteeID, requestData.GroupID)
        http.Error(w, "No pending invitation found", http.StatusNotFound)
        return
    }

    // Begin transaction to update invitation and membership status
    tx, err := db.Begin()
    if err != nil {
        log.Printf("Error beginning transaction: %v", err)
        http.Error(w, "Failed to accept invitation", http.StatusInternalServerError)
        return
    }

    // Update the invitation status to "accepted"
    _, err = tx.Exec(`
        UPDATE group_invitations SET status = 'accepted' 
        WHERE group_id = ? AND invitee_id = ? AND status = 'pending'
    `, requestData.GroupID, requestData.InviteeID)
    if err != nil {
        tx.Rollback()
        log.Printf("Error updating invitation status: %v", err)
        http.Error(w, "Failed to accept invitation", http.StatusInternalServerError)
        return
    }

    // Update the membership status to "accepted" in group_memberships table
    _, err = tx.Exec(`
        INSERT INTO group_memberships (group_id, user_id, status) 
        VALUES (?, ?, 'accepted')
        ON CONFLICT(group_id, user_id) DO UPDATE SET status = 'accepted'
    `, requestData.GroupID, requestData.InviteeID)
    if err != nil {
        tx.Rollback()
        log.Printf("Error updating group membership status: %v", err)
        http.Error(w, "Failed to accept invitation", http.StatusInternalServerError)
        return
    }

    if err := tx.Commit(); err != nil {
        log.Printf("Error committing transaction: %v", err)
        http.Error(w, "Failed to complete acceptance", http.StatusInternalServerError)
        return
    }

    log.Printf("User %d successfully accepted invitation to join group %d", requestData.InviteeID, requestData.GroupID)
    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "message": "Invitation accepted",
    })
}

func RequestToJoinGroup(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")

    var requestData struct {
        GroupID int `json:"groupId"`
    }

    if err := json.NewDecoder(r.Body).Decode(&requestData); err != nil {
        log.Printf("Error decoding join request data: %v", err)
        http.Error(w, "Invalid request format", http.StatusBadRequest)
        return
    }

    // Retrieve user ID from session and log it
    session, err := GetSession(r, db)
    if err != nil {
        log.Printf("Session validation error: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Unauthorized",
        })
        return
    }
    log.Printf("Requesting User ID: %d, Target Group ID: %d", session.UserID, requestData.GroupID)

    // Insert join request
    _, err = db.Exec("INSERT INTO group_invitations (group_id, inviter_id, invitee_id, status, type) VALUES (?, ?, ?, 'pending', 'join_request')",
        requestData.GroupID, session.UserID, session.UserID)
    if err != nil {
        log.Printf("Error inserting join request for user %d to group %d: %v", session.UserID, requestData.GroupID, err)
        http.Error(w, "Failed to send join request", http.StatusInternalServerError)
        return
    }

    log.Printf("Join request successfully submitted for user %d to group %d", session.UserID, requestData.GroupID)
    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "message": "Join request submitted",
    })
}

func AcceptJoinRequest(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")

    var requestData struct {
        GroupID   int `json:"groupId"`
        RequestID int `json:"requestId"`
    }

    if err := json.NewDecoder(r.Body).Decode(&requestData); err != nil {
        log.Printf("Error decoding accept join request data: %v", err)
        http.Error(w, "Invalid request format", http.StatusBadRequest)
        return
    }

    // Retrieve session to validate the creator ID
    session, err := GetSession(r, db)
    if err != nil {
        log.Printf("Session validation error: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Unauthorized",
        })
        return
    }
    log.Printf("Creator User ID (from session): %d, Accepting Join Request ID: %d for Group ID: %d", session.UserID, requestData.RequestID, requestData.GroupID)

    // Check if the session user is actually the creator of the group
    var isCreator bool
    err = db.QueryRow("SELECT EXISTS(SELECT 1 FROM groups WHERE group_id = ? AND creator_id = ?)", requestData.GroupID, session.UserID).Scan(&isCreator)
    if err != nil || !isCreator {
        log.Printf("User %d is not the creator of group %d or error occurred: %v", session.UserID, requestData.GroupID, err)
        http.Error(w, "Permission denied", http.StatusForbidden)
        return
    }

    // Check if the user is already a member to avoid duplicate entries
    var isAlreadyMember bool
    err = db.QueryRow("SELECT EXISTS(SELECT 1 FROM group_memberships WHERE group_id = ? AND user_id = ? AND status = 'accepted')", requestData.GroupID, requestData.RequestID).Scan(&isAlreadyMember)
    if err != nil {
        log.Printf("Error checking if user is already a member: %v", err)
        http.Error(w, "Failed to process request", http.StatusInternalServerError)
        return
    }

    if isAlreadyMember {
        log.Printf("User %d is already a member of group %d. Skipping addition.", requestData.RequestID, requestData.GroupID)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": true,
            "message": "User is already a member",
        })
        return
    }

    // Accept the join request
    tx, err := db.Begin()
    if err != nil {
        log.Printf("Transaction start error: %v", err)
        http.Error(w, "Failed to process request", http.StatusInternalServerError)
        return
    }

    _, err = tx.Exec("UPDATE group_invitations SET status = 'accepted' WHERE invitation_id = ? AND status = 'pending'", requestData.RequestID)
    if err != nil {
        tx.Rollback()
        log.Printf("Error updating join request status: %v", err)
        http.Error(w, "Failed to accept join request", http.StatusInternalServerError)
        return
    }

    _, err = tx.Exec("INSERT INTO group_memberships (group_id, user_id, status) VALUES (?, ?, 'accepted')", requestData.GroupID, requestData.RequestID)
    if err != nil {
        tx.Rollback()
        log.Printf("Error adding user to group members: %v", err)
        http.Error(w, "Failed to add user to group", http.StatusInternalServerError)
        return
    }

    if err := tx.Commit(); err != nil {
        log.Printf("Transaction commit error: %v", err)
        http.Error(w, "Failed to complete request", http.StatusInternalServerError)
        return
    }

    log.Printf("Join request accepted for request ID %d in group %d by creator %d", requestData.RequestID, requestData.GroupID, session.UserID)
    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "message": "Join request accepted",
    })
}

func RejectGroupInvite(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")

    var requestData struct {
        GroupID int `json:"groupId"`
        UserID  int `json:"userId"` // The ID of the user rejecting the invitation
    }

    if err := json.NewDecoder(r.Body).Decode(&requestData); err != nil {
        log.Printf("Error decoding reject invitation data: %v", err)
        http.Error(w, "Invalid request format", http.StatusBadRequest)
        return
    }

    log.Printf("User %d rejecting invitation to group %d", requestData.UserID, requestData.GroupID)

    // Check if the invitation exists and is pending
    var exists bool
    err := db.QueryRow("SELECT EXISTS(SELECT 1 FROM group_invitations WHERE group_id = ? AND invitee_id = ? AND status = 'pending')",
        requestData.GroupID, requestData.UserID).Scan(&exists)
    if err != nil || !exists {
        log.Printf("No pending invitation found for user %d in group %d", requestData.UserID, requestData.GroupID)
        http.Error(w, "No pending invitation found", http.StatusNotFound)
        return
    }

    // Update the invitation status to 'rejected'
    _, err = db.Exec("UPDATE group_invitations SET status = 'rejected' WHERE group_id = ? AND invitee_id = ? AND status = 'pending'",
        requestData.GroupID, requestData.UserID)
    if err != nil {
        log.Printf("Error rejecting invitation: %v", err)
        http.Error(w, "Failed to reject invitation", http.StatusInternalServerError)
        return
    }

    log.Printf("Invitation to group %d rejected by user %d", requestData.GroupID, requestData.UserID)
    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "message": "Invitation rejected",
    })
}

func RejectJoinRequest(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")

    var requestData struct {
        GroupID   int `json:"groupId"`
        RequestID int `json:"requestId"` // The ID of the join request
    }

    if err := json.NewDecoder(r.Body).Decode(&requestData); err != nil {
        log.Printf("Error decoding reject join request data: %v", err)
        http.Error(w, "Invalid request format", http.StatusBadRequest)
        return
    }

    // Retrieve session to validate the creator ID
    session, err := GetSession(r, db)
    if err != nil {
        log.Printf("Session validation error: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Unauthorized",
        })
        return
    }
    log.Printf("Creator User ID (from session): %d, Rejecting Join Request ID: %d for Group ID: %d", session.UserID, requestData.RequestID, requestData.GroupID)

    // Check if the session user is the creator of the group
    var isCreator bool
    err = db.QueryRow("SELECT EXISTS(SELECT 1 FROM groups WHERE group_id = ? AND creator_id = ?)", requestData.GroupID, session.UserID).Scan(&isCreator)
    if err != nil || !isCreator {
        log.Printf("User %d is not the creator of group %d or error occurred: %v", session.UserID, requestData.GroupID, err)
        http.Error(w, "Permission denied", http.StatusForbidden)
        return
    }

    // Update the join request status to 'rejected'
    _, err = db.Exec("UPDATE group_invitations SET status = 'rejected' WHERE invitation_id = ? AND status = 'pending'", requestData.RequestID)
    if err != nil {
        log.Printf("Error rejecting join request: %v", err)
        http.Error(w, "Failed to reject join request", http.StatusInternalServerError)
        return
    }

    log.Printf("Join request ID %d rejected for group %d by creator %d", requestData.RequestID, requestData.GroupID, session.UserID)
    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "message": "Join request rejected",
    })
}

func GetGroups(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    // Set CORS headers
    w.Header().Set("Access-Control-Allow-Origin", "http://localhost:3000")
    w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
    w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")
    w.Header().Set("Access-Control-Allow-Credentials", "true")
    w.Header().Set("Content-Type", "application/json")

    // Handle preflight OPTIONS request
    if r.Method == http.MethodOptions {
        w.WriteHeader(http.StatusOK)
        return
    }

    log.Printf("GetGroups called with method: %s", r.Method)
    log.Printf("Request headers: %+v", r.Header)
    log.Printf("Request cookies: %+v", r.Cookies())

    if r.Method != http.MethodGet {
        log.Printf("Method not allowed: %s", r.Method)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Method not allowed",
        })
        return
    }

    // First check if the database connection is working
    err := db.Ping()
    if err != nil {
        log.Printf("Database connection error: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Database connection error",
            "details": err.Error(),
        })
        return
    }

    session, err := GetSession(r, db)
    if err != nil {
        log.Printf("Session error: %v", err)
        log.Printf("Cookies received: %v", r.Cookies())
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Unauthorized",
            "details": err.Error(),
        })
        return
    }

    log.Printf("Session found for user ID: %d", session.UserID)

    // First check if there are any groups at all
    var groupCount int
    err = db.QueryRow("SELECT COUNT(*) FROM groups").Scan(&groupCount)
    if err != nil {
        log.Printf("Error counting groups: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Error counting groups",
            "details": err.Error(),
        })
        return
    }
    log.Printf("Total number of groups in database: %d", groupCount)

    rows, err := db.Query(`
        SELECT group_id, title, description, creator_id, created_at, avatar
        FROM groups
        ORDER BY created_at DESC
    `)
    if err != nil {
        log.Printf("Database error in GetGroups: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Error fetching groups",
            "details": err.Error(),
        })
        return
    }
    defer rows.Close()

    var groups []map[string]interface{}
    for rows.Next() {
        var id int
        var title, description string
        var creatorID int
        var createdAt time.Time
        var avatar sql.NullString

        if err := rows.Scan(&id, &title, &description, &creatorID, &createdAt, &avatar); err != nil {
            log.Printf("Scan error: %v", err)
            continue
        }

        // Get member count
        memberCount := 0
        err = db.QueryRow("SELECT COUNT(*) FROM group_memberships WHERE group_id = ? AND status = 'accepted'", id).Scan(&memberCount)
        if err != nil {
            log.Printf("Error counting members: %v", err)
        }

        // Check if current user is a member
        var isMember bool
        err = db.QueryRow(`
            SELECT EXISTS(
                SELECT 1 FROM group_memberships 
                WHERE group_id = ? AND user_id = ? AND status = 'accepted'
            )
        `, id, session.UserID).Scan(&isMember)
        if err != nil {
            log.Printf("Error checking membership: %v", err)
            isMember = false
        }

        group := map[string]interface{}{
            "id":          id,
            "title":       title,
            "description": description,
            "creatorId":   creatorID,
            "members":     memberCount,
            "isMember":    isMember,
            "createdAt":   createdAt.Format(time.RFC3339),
            "avatar":      avatar.String,
        }
        
        log.Printf("Adding group: %+v", group)
        groups = append(groups, group)
    }

    log.Printf("Session UserID: %d", session.UserID)
    log.Printf("Total groups found: %d", len(groups))
    log.Printf("Groups to be sent: %+v", groups)

    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "groups":  groups,
    })
}

func GetGroupDetails(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")

	// Extract group ID from URL
	parts := strings.Split(r.URL.Path, "/")
	if len(parts) < 4 {
		http.Error(w, "Invalid URL", http.StatusBadRequest)
		return
	}
	groupID := parts[3]

	// Get group details
	var group struct {
		ID          int       `json:"id"`
		Title       string    `json:"title"`
		Description string    `json:"description"`
		Avatar      string    `json:"avatar"`
		CreatorID   int       `json:"creatorId"`
		CreatedAt   time.Time `json:"createdAt"`
	}

	err := db.QueryRow(`
		SELECT id, title, description, avatar, creator_id, created_at
		FROM groups
		WHERE id = ?`, groupID).Scan(
		&group.ID, &group.Title, &group.Description,
		&group.Avatar, &group.CreatorID, &group.CreatedAt,
	)

	if err != nil {
		if err == sql.ErrNoRows {
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success": false,
				"error":   "Group not found",
			})
		} else {
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success": false,
				"error":   "Failed to fetch group details",
			})
		}
		return
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"group":   group,
	})
}

func GetGroupMembers(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")
	if r.Method == "OPTIONS" {
		return
	}

	log.Printf("GetGroupMembers called with method: %s", r.Method)
	log.Printf("Request headers: %+v", r.Header)
	log.Printf("Request cookies: %+v", r.Cookies())

	// Get group ID from URL
	groupID := strings.TrimPrefix(r.URL.Path, "/api/groups/")
	groupID = strings.TrimSuffix(groupID, "/members")
	log.Printf("Getting members for group ID: %s", groupID)

	// Verify session
	session, err := GetSession(r, db)
	if err != nil {
		log.Printf("Session error: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Unauthorized",
			"details": err.Error(),
		})
		return
	}

	log.Printf("Session found for user ID: %d", session.UserID)

	// Get members
	rows, err := db.Query(`
		SELECT u.user_id, u.nickname, u.avatar, 
			   CASE WHEN g.creator_id = u.user_id THEN 'admin' ELSE 'member' END as role
		FROM users u
		JOIN group_memberships gm ON u.user_id = gm.user_id
		JOIN groups g ON g.group_id = gm.group_id
		WHERE g.group_id = ? AND gm.status = 'accepted'
	`, groupID)
	if err != nil {
		log.Printf("Error fetching group members: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error fetching group members",
			"details": err.Error(),
		})
		return
	}
	defer rows.Close()

	var members []map[string]interface{}
	for rows.Next() {
		var id int
		var nickname string
		var avatar sql.NullString
		var role string
		
		err := rows.Scan(&id, &nickname, &avatar, &role)
		if err != nil {
			log.Printf("Error scanning member row: %v", err)
			continue
		}

		member := map[string]interface{}{
			"id":       id,
			"nickname": nickname,
			"avatar":   avatar.String,
			"role":     role,
		}
		members = append(members, member)
		log.Printf("Added member: %+v", member)
	}

	log.Printf("Total members found: %d", len(members))
	log.Printf("Members to be sent: %+v", members)

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"members": members,
	})
}

func RemoveGroupMember(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	if r.Method != http.MethodDelete {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	session, err := GetSession(r, db)
	if err != nil {
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	parts := strings.Split(r.URL.Path, "/")
	if len(parts) != 6 {
		http.Error(w, "Invalid URL", http.StatusBadRequest)
		return
	}
	
	groupID := parts[3]
	memberID := parts[5]

	// Verify creator
	var creatorID int
	err = db.QueryRow("SELECT creator_id FROM groups WHERE group_id = ?", groupID).Scan(&creatorID)
	if err != nil || session.UserID != creatorID {
		http.Error(w, "Not authorized", http.StatusForbidden)
		return
	}

	// Remove member
	_, err = db.Exec("DELETE FROM group_memberships WHERE group_id = ? AND user_id = ?", groupID, memberID)
	if err != nil {
		http.Error(w, "Failed to remove member", http.StatusInternalServerError)
		return
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"message": "Member removed successfully",
	})
}