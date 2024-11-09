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
    var data struct {
        FollowerID int `json:"followerId"`
        FollowedID int `json:"followedId"`
    }
    
    // Decode the JSON request and log the raw input for debugging
    if err := json.NewDecoder(r.Body).Decode(&data); err != nil {
        log.Printf("Error decoding follow request JSON: %v", err)
        http.Error(w, "Invalid request", http.StatusBadRequest)
        return
    }

    log.Printf("Decoded follow request: FollowerID = %d, FollowedID = %d", data.FollowerID, data.FollowedID)

    // Check if the follower and followed users exist
    var followerExists, followedExists int
    err := db.QueryRow("SELECT COUNT(*) FROM users WHERE user_id = ?", data.FollowerID).Scan(&followerExists)
    if err != nil || followerExists == 0 {
        log.Printf("Follower with ID %d not found", data.FollowerID)
        http.Error(w, "Follower not found", http.StatusNotFound)
        return
    }

    err = db.QueryRow("SELECT COUNT(*) FROM users WHERE user_id = ?", data.FollowedID).Scan(&followedExists)
    if err != nil || followedExists == 0 {
        log.Printf("Followed user with ID %d not found", data.FollowedID)
        http.Error(w, "Followed user not found", http.StatusNotFound)
        return
    }

    // Check profile visibility of the followed user
    var profileVisibility string
    err = db.QueryRow("SELECT profile_visibility FROM users WHERE user_id = ?", data.FollowedID).Scan(&profileVisibility)
    if err != nil {
        log.Printf("Error checking profile visibility for user %d: %v", data.FollowedID, err)
        http.Error(w, "User not found", http.StatusNotFound)
        return
    }

    // Determine follow status based on profile visibility
    var status string

    if profileVisibility == "public" {
        status = "accepted"
        log.Printf("Follow request auto-accepted due to public profile visibility for user %d", data.FollowedID)
        NotifyFollowAccepted(db, data.FollowerID, data.FollowedID)
    } else {
        status = "pending"
        log.Printf("Follow request set to pending due to private profile visibility for user %d", data.FollowedID)
        NotifyNewFollowRequest(db, data.FollowerID, data.FollowedID)
    }

    // Insert follow request
    _, err = db.Exec("INSERT OR IGNORE INTO followers (follower_id, followed_id, status) VALUES (?, ?, ?)", data.FollowerID, data.FollowedID, status)
    if err != nil {
        log.Printf("Error inserting follow request: %v", err)
        http.Error(w, "Database error", http.StatusInternalServerError)
        return
    }

    log.Printf("Follow request successfully processed with status: %s", status)
    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "status":  status,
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

func GetFollowingList(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")

    userID := r.URL.Query().Get("userId")

    rows, err := db.Query("SELECT u.user_id, u.nickname FROM users u JOIN followers f ON u.user_id = f.followed_id WHERE f.follower_id = ? AND f.status = 'accepted'", userID)
    if err != nil {
        log.Printf("Error retrieving following list for user %s: %v", userID, err)
        http.Error(w, "Failed to retrieve following list", http.StatusInternalServerError)
        return
    }
    defer rows.Close()

    var following []map[string]interface{}
    for rows.Next() {
        var followedID int
        var nickname string
        if err := rows.Scan(&followedID, &nickname); err != nil {
            log.Printf("Error scanning following for user %s: %v", userID, err)
            continue
        }
        following = append(following, map[string]interface{}{
            "id":       followedID,
            "nickname": nickname,
        })
    }

    if err := rows.Err(); err != nil {
        log.Printf("Error iterating through following for user %s: %v", userID, err)
        http.Error(w, "Failed to retrieve following list", http.StatusInternalServerError)
        return
    }

    log.Printf("Successfully retrieved following list for user %s", userID)
    json.NewEncoder(w).Encode(map[string]interface{}{
        "success":  true,
        "following": following,
    })
}

func GetFollowersList(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    userIDStr := r.URL.Query().Get("userId")
    userID, err := strconv.Atoi(userIDStr)
    if err != nil || userID == 0 {
        log.Printf("Invalid user ID in followers request: %s", userIDStr)
        respondJSON(w, http.StatusBadRequest, map[string]interface{}{
            "success": false, "error": "Invalid user ID",
        })
        return
    }

    // Check profile visibility and retrieve followers based on that
    var profileVisibility string
    err = db.QueryRow("SELECT profile_visibility FROM users WHERE user_id = ?", userID).Scan(&profileVisibility)
    if err != nil {
        log.Printf("Error checking profile visibility for user %d: %v", userID, err)
        respondJSON(w, http.StatusNotFound, map[string]interface{}{
            "success": false, "error": "User not found",
        })
        return
    }

    // Retrieve followers with accepted status only
    query := "SELECT u.user_id, u.nickname FROM users u JOIN followers f ON u.user_id = f.follower_id WHERE f.followed_id = ? AND f.status = 'accepted'"
    rows, err := db.Query(query, userID)
    if err != nil {
        log.Printf("Error retrieving followers list for user %d: %v", userID, err)
        respondJSON(w, http.StatusInternalServerError, map[string]interface{}{
            "success": false, "error": "Failed to retrieve followers",
        })
        return
    }
    defer rows.Close()

    var followers []map[string]interface{}
    for rows.Next() {
        var followerID int
        var nickname string
        if err := rows.Scan(&followerID, &nickname); err != nil {
            log.Printf("Error scanning follower for user %d: %v", userID, err)
            continue
        }
        followers = append(followers, map[string]interface{}{
            "id":       followerID,
            "nickname": nickname,
        })
    }

    log.Printf("Successfully retrieved followers list for user %d", userID)
    respondJSON(w, http.StatusOK, map[string]interface{}{
        "success": true, "followers": followers,
    })
}