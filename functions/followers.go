package forum

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"log"
    "strconv"
)

func respondJSON(w http.ResponseWriter, status int, data map[string]interface{}) {
    w.Header().Set("Content-Type", "application/json")
    w.WriteHeader(status)
    json.NewEncoder(w).Encode(data)
}

func HandleFollowRequest(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")
    
    // Get follower ID from session
    session, err := GetSession(r, db)
    if err != nil {
        log.Printf("Error getting session: %v", err)
        http.Error(w, "Not authenticated", http.StatusUnauthorized)
        return
    }
    followerID := session.UserID

    // Get target user ID from request
    var data struct {
        TargetUserId string `json:"targetUserId"`
    }
    
    if err := json.NewDecoder(r.Body).Decode(&data); err != nil {
        log.Printf("Error decoding follow request JSON: %v", err)
        http.Error(w, "Invalid request", http.StatusBadRequest)
        return
    }

    followedID, err := strconv.Atoi(data.TargetUserId)
    if err != nil {
        log.Printf("Error converting target user ID: %v", err)
        http.Error(w, "Invalid target user ID", http.StatusBadRequest)
        return
    }

    log.Printf("Processing follow request: FollowerID = %d, FollowedID = %d", followerID, followedID)

    // Check if the followed user exists and get their profile visibility
    var followedExists bool
    var profileVisibility string
    err = db.QueryRow("SELECT EXISTS(SELECT 1 FROM users WHERE user_id = ?), COALESCE(profile_visibility, 'public') FROM users WHERE user_id = ?", 
        followedID, followedID).Scan(&followedExists, &profileVisibility)
    if err != nil {
        log.Printf("Error checking user and profile visibility: %v", err)
        http.Error(w, "Server error", http.StatusInternalServerError)
        return
    }
    if !followedExists {
        log.Printf("Followed user with ID %d not found", followedID)
        http.Error(w, "Target user not found", http.StatusNotFound)
        return
    }

    log.Printf("User %d profile visibility: %s", followedID, profileVisibility)

    // Check if already following
    var exists int
    err = db.QueryRow("SELECT COUNT(*) FROM followers WHERE follower_id = ? AND followed_id = ?", 
        followerID, followedID).Scan(&exists)
    if err != nil {
        log.Printf("Error checking existing follow relationship: %v", err)
        http.Error(w, "Server error", http.StatusInternalServerError)
        return
    }
    if exists > 0 {
        http.Error(w, "Already following or pending", http.StatusConflict)
        return
    }

    // Set status based on profile visibility
    status := "pending"
    // Default to accepted if profile_visibility is empty or public
    if profileVisibility == "" || profileVisibility == "public" {
        status = "accepted"
        log.Printf("Setting follow status to accepted for public profile")
    } else {
        log.Printf("Setting follow status to pending for private profile")
    }

    // Create follow request/relationship
    _, err = db.Exec("INSERT INTO followers (follower_id, followed_id, status) VALUES (?, ?, ?)",
        followerID, followedID, status)
    if err != nil {
        log.Printf("Error creating follow request: %v", err)
        http.Error(w, "Server error", http.StatusInternalServerError)
        return
    }

    // Return success response
    message := "Follow request sent"
    if status == "accepted" {
        message = "Now following user"
    }
    
    log.Printf("Follow request processed. Status: %s, Message: %s", status, message)
    
    respondJSON(w, http.StatusOK, map[string]interface{}{
        "success": true,
        "message": message,
        "status": status,
    })
}

func HandleUnfollow(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")
    var data struct {
        FollowerID int `json:"followerId"`
        FollowedID int `json:"followedId"`
    }
    if err := json.NewDecoder(r.Body).Decode(&data); err != nil {
        http.Error(w, "Invalid request", http.StatusBadRequest)
        return
    }

    _, err := db.Exec("DELETE FROM followers WHERE follower_id = ? AND followed_id = ?", data.FollowerID, data.FollowedID)
    if err != nil {
        http.Error(w, "Database error", http.StatusInternalServerError)
        return
    }

    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "message": "Unfollowed successfully",
    })
}

func HandleCheckFollow(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")
    var data struct {
        FollowerID int `json:"followerId"`
        FollowedID int `json:"followedId"`
    }
    if err := json.NewDecoder(r.Body).Decode(&data); err != nil {
        http.Error(w, "Invalid request", http.StatusBadRequest)
        return
    }

    var status string
    err := db.QueryRow("SELECT status FROM followers WHERE follower_id = ? AND followed_id = ?", data.FollowerID, data.FollowedID).Scan(&status)
    if err == sql.ErrNoRows {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "following": false,
        })
        return
    } else if err != nil {
        http.Error(w, "Database error", http.StatusInternalServerError)
        return
    }

    json.NewEncoder(w).Encode(map[string]interface{}{
        "following": status == "accepted",
    })
}

func FollowRequestHandler(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    var req struct {
        FollowerID int `json:"follower_id"`
        FollowedID int `json:"followed_id"`
    }

    // Decode JSON request body
    if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
        log.Printf("Error decoding follow request JSON: %v", err)
        http.Error(w, "Invalid request format", http.StatusBadRequest)
        return
    }

    log.Printf("Follow request received: FollowerID = %d, FollowedID = %d", req.FollowerID, req.FollowedID)

    // Check if the follower user exists
    var followerExists int
    err := db.QueryRow("SELECT COUNT(*) FROM users WHERE user_id = ?", req.FollowerID).Scan(&followerExists)
    if err != nil {
        log.Printf("Database error checking follower existence: %v", err)
        http.Error(w, "Internal server error", http.StatusInternalServerError)
        return
    }
    if followerExists == 0 {
        log.Printf("Follower with ID %d not found", req.FollowerID)
        http.Error(w, "Follower not found", http.StatusNotFound)
        return
    }

    // Check if the followed user exists
    var followedExists int
    err = db.QueryRow("SELECT COUNT(*) FROM users WHERE user_id = ?", req.FollowedID).Scan(&followedExists)
    if err != nil {
        log.Printf("Database error checking followed user existence: %v", err)
        http.Error(w, "Internal server error", http.StatusInternalServerError)
        return
    }
    if followedExists == 0 {
        log.Printf("Followed user with ID %d not found", req.FollowedID)
        http.Error(w, "Followed user not found", http.StatusNotFound)
        return
    }

    // Insert follow request into the followers table
    _, err = db.Exec("INSERT INTO followers (follower_id, followed_id, status) VALUES (?, ?, ?)", req.FollowerID, req.FollowedID, "pending")
    if err != nil {
        log.Printf("Error inserting follow request into database: %v", err)
        http.Error(w, "Failed to send follow request", http.StatusInternalServerError)
        return
    }

    log.Printf("Follow request successfully sent from %d to %d", req.FollowerID, req.FollowedID)
    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "message": "Follow request sent successfully.",
    })
}

// AcceptFollowRequest handles accepting a follow request
func HandleAcceptFollowRequest(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")
    var data struct {
        FollowerID int `json:"followerId"`
        FollowedID int `json:"followedId"`
    }
    if err := json.NewDecoder(r.Body).Decode(&data); err != nil {
        log.Printf("Error decoding accept follow request JSON: %v", err)
        http.Error(w, "Invalid request format", http.StatusBadRequest)
        return
    }

    result, err := db.Exec("UPDATE followers SET status = 'accepted' WHERE follower_id = ? AND followed_id = ? AND status = 'pending'", data.FollowerID, data.FollowedID)
    if err != nil {
        log.Printf("Error accepting follow request: %v", err)
        http.Error(w, "Database error", http.StatusInternalServerError)
        return
    }

    rowsAffected, _ := result.RowsAffected()
    if rowsAffected == 0 {
        log.Printf("No pending follow request found from %d to %d", data.FollowerID, data.FollowedID)
        http.Error(w, "No pending follow request found", http.StatusNotFound)
        return
    }

    log.Printf("Follow request accepted from %d to %d", data.FollowerID, data.FollowedID)
    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "message": "Follow request accepted",
    })
    NotifyFollowAccepted(db, data.FollowerID, data.FollowedID)
}

// RejectFollowRequest handles rejecting a follow request
func HandleRejectFollowRequest(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")
    var data struct {
        FollowerID int `json:"followerId"`
        FollowedID int `json:"followedId"`
    }
    if err := json.NewDecoder(r.Body).Decode(&data); err != nil {
        log.Printf("Error decoding reject follow request JSON: %v", err)
        http.Error(w, "Invalid request format", http.StatusBadRequest)
        return
    }

    result, err := db.Exec("DELETE FROM followers WHERE follower_id = ? AND followed_id = ? AND status = 'pending'", data.FollowerID, data.FollowedID)
    if err != nil {
        log.Printf("Error rejecting follow request: %v", err)
        http.Error(w, "Database error", http.StatusInternalServerError)
        return
    }

    rowsAffected, _ := result.RowsAffected()
    if rowsAffected == 0 {
        log.Printf("No pending follow request found from %d to %d", data.FollowerID, data.FollowedID)
        http.Error(w, "No pending follow request found", http.StatusNotFound)
        return
    }

    log.Printf("Follow request rejected from %d to %d", data.FollowerID, data.FollowedID)
    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "message": "Follow request rejected",
    })
}

// GetFollowingList returns the list of users that the specified user is following
func GetFollowingList(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    // Enable CORS headers
    w.Header().Set("Access-Control-Allow-Origin", "http://localhost:3000")
    w.Header().Set("Access-Control-Allow-Credentials", "true")
    w.Header().Set("Content-Type", "application/json")

    // Get userID from query parameters
    userIDStr := r.URL.Query().Get("userId")
    if userIDStr == "" {
        log.Printf("No userId provided in query parameters")
        respondJSON(w, http.StatusBadRequest, map[string]interface{}{
            "success": false,
            "error": "User ID is required",
        })
        return
    }

    userID, err := strconv.Atoi(userIDStr)
    if err != nil {
        log.Printf("Invalid userID format: %v", err)
        respondJSON(w, http.StatusBadRequest, map[string]interface{}{
            "success": false,
            "error": "Invalid user ID format",
        })
        return
    }

    // Query to get users being followed
    query := `
        SELECT u.user_id, u.nickname
        FROM users u
        INNER JOIN followers f ON u.user_id = f.followed_id
        WHERE f.follower_id = ? AND f.status = 'accepted'
        ORDER BY f.created_at DESC
    `

    rows, err := db.Query(query, userID)
    if err != nil {
        log.Printf("Database query error: %v", err)
        respondJSON(w, http.StatusInternalServerError, map[string]interface{}{
            "success": false,
            "error": "Failed to fetch following list",
        })
        return
    }
    defer rows.Close()

    var users []map[string]interface{}
    for rows.Next() {
        var id int
        var nickname string
        if err := rows.Scan(&id, &nickname); err != nil {
            log.Printf("Error scanning row: %v", err)
            continue
        }
        users = append(users, map[string]interface{}{
            "id": id,
            "nickname": nickname,
        })
    }

    if err = rows.Err(); err != nil {
        log.Printf("Error iterating rows: %v", err)
        respondJSON(w, http.StatusInternalServerError, map[string]interface{}{
            "success": false,
            "error": "Error processing results",
        })
        return
    }

    respondJSON(w, http.StatusOK, map[string]interface{}{
        "success": true,
        "users": users,
    })
}

// GetFollowersList returns the list of users who follow the specified user
func GetFollowersList(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    if r.Method != http.MethodGet {
        http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
        return
    }

    // Get user ID from query parameters
    userIDStr := r.URL.Query().Get("userId")
    if userIDStr == "" {
        http.Error(w, "Missing userId parameter", http.StatusBadRequest)
        return
    }

    userID, err := strconv.Atoi(userIDStr)
    if err != nil {
        http.Error(w, "Invalid userId", http.StatusBadRequest)
        return
    }

    // Query to get followers
    rows, err := db.Query(`
        SELECT u.user_id, u.username, u.first_name, u.last_name, u.avatar
        FROM users u
        INNER JOIN followers f ON u.user_id = f.follower_id
        WHERE f.followed_id = ? AND f.status = 'accepted'
    `, userID)
    if err != nil {
        http.Error(w, err.Error(), http.StatusInternalServerError)
        return
    }
    defer rows.Close()

    var followers []map[string]interface{}
    for rows.Next() {
        var follower struct {
            ID        int
            Username  string
            FirstName sql.NullString
            LastName  sql.NullString
            Avatar    sql.NullString
        }
        
        err := rows.Scan(&follower.ID, &follower.Username, &follower.FirstName, &follower.LastName, &follower.Avatar)
        if err != nil {
            http.Error(w, err.Error(), http.StatusInternalServerError)
            return
        }

        followers = append(followers, map[string]interface{}{
            "id":        follower.ID,
            "username":  follower.Username,
            "firstName": follower.FirstName.String,
            "lastName":  follower.LastName.String,
            "avatar":    follower.Avatar.String,
        })
    }

    if err = rows.Err(); err != nil {
        http.Error(w, err.Error(), http.StatusInternalServerError)
        return
    }

    w.Header().Set("Content-Type", "application/json")
    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "users":   followers,
    })
}
