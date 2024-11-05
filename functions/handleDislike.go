package forum

import (
    "log"
    "net/http"
    "strconv"
    "encoding/json"
    "database/sql"
)

func HandleDislikePost(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")
    
    session, err := GetSession(r, db)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": err.Error(),
        })
        return
    }

    postID, err := strconv.Atoi(r.FormValue("postID"))
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Invalid post ID",
        })
        return
    }

    user, err := GetUserByID(db, session.UserID)
    if err != nil {
        log.Printf("Error getting user info: %v", err)
    } else {
        log.Printf("User %s (ID: %d) disliked post %d", user.NickName, session.UserID, postID)
    }

    _, err = db.Exec("DELETE FROM post_likes WHERE user_id = ? AND post_id = ?", session.UserID, postID)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": err.Error(),
        })
        return
    }

    var exists bool
    err = db.QueryRow("SELECT EXISTS(SELECT 1 FROM post_dislikes WHERE user_id = ? AND post_id = ?)", session.UserID, postID).Scan(&exists)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": err.Error(),
        })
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
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": err.Error(),
        })
        return
    }

    var likeCount, dislikeCount int
    err = db.QueryRow("SELECT COUNT(*) FROM post_likes WHERE post_id = ?", postID).Scan(&likeCount)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": err.Error(),
        })
        return
    }
    
    err = db.QueryRow("SELECT COUNT(*) FROM post_dislikes WHERE post_id = ?", postID).Scan(&dislikeCount)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": err.Error(),
        })
        return
    }

    response := map[string]interface{}{
        "success": true,
        "likeCount": likeCount,
        "dislikeCount": dislikeCount,
    }
    json.NewEncoder(w).Encode(response)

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
    w.Header().Set("Content-Type", "application/json")
    
    session, err := GetSession(r, db)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": err.Error(),
        })
        return
    }

    commentID, err := strconv.Atoi(r.FormValue("commentID"))
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Invalid comment ID",
        })
        return
    }

    user, err := GetUserByID(db, session.UserID)
    if err != nil {
        log.Printf("Error getting user info: %v", err)
    } else {
        log.Printf("User %s (ID: %d) disliked comment %d", user.NickName, session.UserID, commentID)
    }

    _, err = db.Exec("DELETE FROM comment_likes WHERE user_id = ? AND comment_id = ?", session.UserID, commentID)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": err.Error(),
        })
        return
    }

    var exists bool
    err = db.QueryRow("SELECT EXISTS(SELECT 1 FROM comment_dislikes WHERE user_id = ? AND comment_id = ?)", session.UserID, commentID).Scan(&exists)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": err.Error(),
        })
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
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": err.Error(),
        })
        return
    }

    var likeCount, dislikeCount int
    err = db.QueryRow("SELECT COUNT(*) FROM comment_likes WHERE comment_id = ?", commentID).Scan(&likeCount)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": err.Error(),
        })
        return
    }
    
    err = db.QueryRow("SELECT COUNT(*) FROM comment_dislikes WHERE comment_id = ?", commentID).Scan(&dislikeCount)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": err.Error(),
        })
        return
    }

    response := map[string]interface{}{
        "success": true,
        "likeCount": likeCount,
        "dislikeCount": dislikeCount,
    }
    json.NewEncoder(w).Encode(response)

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
