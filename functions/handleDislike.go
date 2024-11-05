package forum

import (
	"log"
	"net/http"
	"strconv"
	"encoding/json"
	"database/sql"
)

// var database *sql.DB

func HandleDislikePost(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    session, err := GetSession(r, db)
    if err != nil {
        http.Error(w, err.Error(), http.StatusInternalServerError)
        return
    }

    postID, err := strconv.Atoi(r.FormValue("postID"))
    if err != nil {
        http.Error(w, "Invalid post ID", http.StatusBadRequest)
        return
    }

    user, err := GetUserByID(db, session.UserID)
    if err != nil {
        log.Printf("Error getting user info: %v", err)
    } else {
        log.Printf("User %s (ID: %d) disliked post %d", user.NickName, session.UserID, postID)
    }

    // Remove any existing like
    _, err = db.Exec("DELETE FROM post_likes WHERE user_id = ? AND post_id = ?", session.UserID, postID)
    if err != nil {
        http.Error(w, err.Error(), http.StatusInternalServerError)
        return
    }

    // Toggle dislike
    var exists bool
    err = db.QueryRow("SELECT EXISTS(SELECT 1 FROM post_dislikes WHERE user_id = ? AND post_id = ?)", session.UserID, postID).Scan(&exists)
    if err != nil {
        http.Error(w, err.Error(), http.StatusInternalServerError)
        return
    }

    if exists {
        _, err = db.Exec("DELETE FROM post_dislikes WHERE user_id = ? AND post_id = ?", session.UserID, postID)
    } else {
        postDislike := &PostDislike{
            UserID:    session.UserID,
            PostID:    postID,
            IsDislike: true,
        }
        err = InsertPostDislike(db, postDislike)
    }

    if err != nil {
        http.Error(w, err.Error(), http.StatusInternalServerError)
        return
    }

    var likeCount, dislikeCount int
    err = db.QueryRow("SELECT COUNT(*) FROM post_likes WHERE post_id = ?", postID).Scan(&likeCount)
    if err != nil {
        http.Error(w, err.Error(), http.StatusInternalServerError)
        return
    }
    err = db.QueryRow("SELECT COUNT(*) FROM post_dislikes WHERE post_id = ?", postID).Scan(&dislikeCount)
    if err != nil {
        http.Error(w, err.Error(), http.StatusInternalServerError)
        return
    }

    w.Header().Set("Content-Type", "application/json")
    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "likeCount": likeCount,
        "dislikeCount": dislikeCount,
    })

    // // After updating likes/dislikes
    newLikeMessage := Message{
        Type: "post_like_update",
        Content: map[string]interface{}{
            "postID": postID,
            "likeCount": likeCount,
            "dislikeCount": dislikeCount,
        },
    }
    BroadcastToAll(newLikeMessage)
}

func HandleDislikeComment(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    session, err := GetSession(r, db)
    if err != nil {
        http.Error(w, err.Error(), http.StatusInternalServerError)
        return
    }

    commentID, err := strconv.Atoi(r.FormValue("commentID"))
    if err != nil {
        http.Error(w, "Invalid comment ID", http.StatusBadRequest)
        return
    }

    user, err := GetUserByID(db, session.UserID)
    if err != nil {
        log.Printf("Error getting user info: %v", err)
    } else {
        log.Printf("User %s (ID: %d) disliked comment %d", user.NickName, session.UserID, commentID)
    }

    // Remove any existing like
    _, err = db.Exec("DELETE FROM comment_likes WHERE user_id = ? AND comment_id = ?", session.UserID, commentID)
    if err != nil {
        http.Error(w, err.Error(), http.StatusInternalServerError)
        return
    }

    // Toggle dislike
    var exists bool
    err = db.QueryRow("SELECT EXISTS(SELECT 1 FROM comment_dislikes WHERE user_id = ? AND comment_id = ?)", session.UserID, commentID).Scan(&exists)
    if err != nil {
        http.Error(w, err.Error(), http.StatusInternalServerError)
        return
    }

    if exists {
        _, err = db.Exec("DELETE FROM comment_dislikes WHERE user_id = ? AND comment_id = ?", session.UserID, commentID)
    } else {
        commentDislike := &CommentDislike{
            UserID:    session.UserID,
            CommentID: commentID,
            IsDislike: true,
        }
        err = InsertCommentDislike(db, commentDislike)
    }

    if err != nil {
        http.Error(w, err.Error(), http.StatusInternalServerError)
        return
    }

    var likeCount, dislikeCount int
    err = db.QueryRow("SELECT COUNT(*) FROM comment_likes WHERE comment_id = ?", commentID).Scan(&likeCount)
    if err != nil {
        http.Error(w, err.Error(), http.StatusInternalServerError)
        return
    }
    err = db.QueryRow("SELECT COUNT(*) FROM comment_dislikes WHERE comment_id = ?", commentID).Scan(&dislikeCount)
    if err != nil {
        http.Error(w, err.Error(), http.StatusInternalServerError)
        return
    }

    w.Header().Set("Content-Type", "application/json")
    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "likeCount": likeCount,
        "dislikeCount": dislikeCount,
    })

    // After updating likes/dislikes
    newCommentLikeMessage := Message{
        Type: "comment_like_update",
        Content: map[string]interface{}{
            "commentID": commentID,
            "likeCount": likeCount,
            "dislikeCount": dislikeCount,
        },
    }
    BroadcastToAll(newCommentLikeMessage)
}