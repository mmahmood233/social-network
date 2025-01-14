package forum

import (
	"database/sql"
	"encoding/json"
	"log"
	"net/http"
	"time"
)

func CreateGroup(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")

	// Ensure the request is a POST
	if r.Method != http.MethodPost {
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
	}
	err := json.NewDecoder(r.Body).Decode(&requestData)
	if err != nil {
		log.Printf("Error decoding request JSON: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Invalid request format",
		})
		return
	}

	// Get session to retrieve the user ID of the creator
	session, err := GetSession(r, db)
	if err != nil {
		log.Printf("Session validation error: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

	// Create the group
	result, err := db.Exec(`
        INSERT INTO groups (title, description, creator_id, created_at)
        VALUES (?, ?, ?, CURRENT_TIMESTAMP)
    `, requestData.Title, requestData.Description, session.UserID)
	if err != nil {
		log.Printf("Error inserting group into database: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error creating group",
		})
		return
	}

	groupID, err := result.LastInsertId()
	if err != nil {
		log.Printf("Error fetching last insert ID for group: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error creating group",
		})
		return
	}

	log.Printf("Group created with ID %d by user %d", groupID, session.UserID)

	// Automatically add the creator as an accepted member
	_, err = db.Exec(`
        INSERT INTO group_memberships (group_id, user_id, status)
        VALUES (?, ?, 'accepted')
    `, groupID, session.UserID)
	if err != nil {
		log.Printf("Error adding creator to group_memberships: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error adding creator to group",
		})
		return
	}

	log.Printf("User %d added as a member to group %d", session.UserID, groupID)

	// Respond with success and group details
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"group": map[string]interface{}{
			"groupId":     groupID,
			"title":       requestData.Title,
			"description": requestData.Description,
			"creatorId":   session.UserID,
			"createdAt":   time.Now().Format(time.RFC3339),
		},
	})
}

func InviteToGroup(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")

    var inviteData struct {
        GroupID  int `json:"groupId"`
        InviteeID int `json:"inviteeId"`
    }

    if err := json.NewDecoder(r.Body).Decode(&inviteData); err != nil {
        log.Printf("Error decoding invite data: %v", err)
        http.Error(w, "Invalid request format", http.StatusBadRequest)
        return
    }

    // Retrieve the inviter's ID from the session
    session, err := GetSession(r, db)
    if err != nil {
        log.Printf("Session validation error: %v", err)
        http.Error(w, "Unauthorized", http.StatusUnauthorized)
        return
    }

    inviterID := session.UserID
    log.Printf("Attempting to invite user %d to group %d by inviter %d", inviteData.InviteeID, inviteData.GroupID, inviterID)

    // Check if inviter is a member of the group
    var isMember bool
    err = db.QueryRow("SELECT EXISTS(SELECT 1 FROM group_memberships WHERE group_id = ? AND user_id = ? AND status = 'accepted')", inviteData.GroupID, inviterID).Scan(&isMember)
    if err != nil || !isMember {
        log.Printf("Inviter %d is not a member of group %d", inviterID, inviteData.GroupID)
        http.Error(w, "Permission denied", http.StatusForbidden)
        return
    }

    // Insert invitation record
    _, err = db.Exec("INSERT INTO group_invitations (group_id, inviter_id, invitee_id, status, type) VALUES (?, ?, ?, 'pending', 'invitation')",
        inviteData.GroupID, inviterID, inviteData.InviteeID)
    if err != nil {
        log.Printf("Error inserting invitation: %v", err)
        http.Error(w, "Failed to send invitation", http.StatusInternalServerError)
        return
    }

    log.Printf("Invitation sent successfully from %d to %d for group %d", inviterID, inviteData.InviteeID, inviteData.GroupID)
    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "message": "Invitation sent successfully",
    })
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
    w.Header().Set("Content-Type", "application/json")

    if r.Method != http.MethodGet {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Method not allowed",
        })
        return
    }

    session, err := GetSession(r, db)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Unauthorized",
        })
        return
    }

    // Changed the query to use group_id instead of id
    rows, err := db.Query(`
        SELECT group_id, title, description, creator_id, created_at
        FROM groups
        ORDER BY created_at DESC
    `)
    if err != nil {
        log.Printf("Database error: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Error fetching groups",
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

        if err := rows.Scan(&id, &title, &description, &creatorID, &createdAt); err != nil {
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