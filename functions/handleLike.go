package forum

import (
    "log"
    "net/http"
    // "strconv"
    "encoding/json"
    "database/sql"
)

// HandleLikePost toggles a like on a post for the logged-in user
func HandleLikePost(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")

    // Verify user session
    session, err := GetSession(r, db)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Unauthorized",
        })
        return
    }

    // Parse postID from JSON body
    var requestData struct {
        PostID int `json:"postID"`
    }

    if err := json.NewDecoder(r.Body).Decode(&requestData); err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Invalid request format",
        })
        return
    }

    postID := requestData.PostID
    if postID <= 0 {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Invalid post ID",
        })
        return
    }

    log.Printf("User %d is attempting to like post %d", session.UserID, postID)

    // Remove any existing dislike for this post by the user
    _, err = db.Exec("DELETE FROM post_dislikes WHERE user_id = ? AND post_id = ?", session.UserID, postID)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Error removing dislike",
        })
        return
    }

    // Toggle the like status
    postLike := &PostLike{
        UserID: session.UserID,
        PostID: postID,
        IsLike: true,
    }
    err = InsertPostLike(db, postLike)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Error processing like",
        })
        return
    }

    // Count the updated like and dislike totals for the post
    var likeCount, dislikeCount int
    err = db.QueryRow("SELECT COUNT(*) FROM post_likes WHERE post_id = ?", postID).Scan(&likeCount)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Error counting likes",
        })
        return
    }

    err = db.QueryRow("SELECT COUNT(*) FROM post_dislikes WHERE post_id = ?", postID).Scan(&dislikeCount)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Error counting dislikes",
        })
        return
    }

    // Send a success response with like and dislike counts
    json.NewEncoder(w).Encode(map[string]interface{}{
        "success":     true,
        "likeCount":   likeCount,
        "dislikeCount": dislikeCount,
    })

    // Broadcast the updated like/dislike count
    newLikeMessage := Message{
        Type: "post_like_update",
        Content: map[string]interface{}{
            "postID":      postID,
            "likeCount":   likeCount,
            "dislikeCount": dislikeCount,
        },
    }
    BroadcastToAll(newLikeMessage)
}

func HandleLikeComment(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")

    // Verify user session
    session, err := GetSession(r, db)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Unauthorized",
        })
        return
    }

    // Parse commentID from JSON body
    var requestData struct {
        CommentID int `json:"commentID"`
    }

    if err := json.NewDecoder(r.Body).Decode(&requestData); err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Invalid request format",
        })
        return
    }

    commentID := requestData.CommentID
    if commentID <= 0 {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Invalid comment ID",
        })
        return
    }

    log.Printf("User %d is attempting to like comment %d", session.UserID, commentID)

    // Remove any existing dislike for this comment by the user
    _, err = db.Exec("DELETE FROM comment_dislikes WHERE user_id = ? AND comment_id = ?", session.UserID, commentID)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Error removing dislike",
        })
        return
    }

    // Toggle the like status
    commentLike := &CommentLike{
        UserID:   session.UserID,
        CommentID: commentID,
        IsLike:   true,
    }
    err = InsertCommentLike(db, commentLike)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Error processing like",
        })
        return
    }

    // Count the updated like and dislike totals for the comment
    var likeCount, dislikeCount int
    err = db.QueryRow("SELECT COUNT(*) FROM comment_likes WHERE comment_id = ?", commentID).Scan(&likeCount)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Error counting likes",
        })
        return
    }

    err = db.QueryRow("SELECT COUNT(*) FROM comment_dislikes WHERE comment_id = ?", commentID).Scan(&dislikeCount)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Error counting dislikes",
        })
        return
    }

    // Send a success response with like and dislike counts
    json.NewEncoder(w).Encode(map[string]interface{}{
        "success":     true,
        "likeCount":   likeCount,
        "dislikeCount": dislikeCount,
    })

    // Broadcast the updated like/dislike count
    newCommentLikeMessage := Message{
        Type: "comment_like_update",
        Content: map[string]interface{}{
            "commentID":   commentID,
            "likeCount":   likeCount,
            "dislikeCount": dislikeCount,
        },
    }
    BroadcastToAll(newCommentLikeMessage)
}