package forum

import (
    "net/http"
    "strconv"
    "strings"
    "time"
    "log"
    // "html"
    "database/sql"
    "fmt"
    "encoding/json"
)

func CreateComment(w http.ResponseWriter, r *http.Request, db *sql.DB) error {
    w.Header().Set("Content-Type", "application/json")
    
    if r.Method != http.MethodPost {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Invalid request method",
        })
        return fmt.Errorf("Invalid request method")
    }

    session, err := GetSession(r, db)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Unauthorized",
        })
        return fmt.Errorf("Unauthorized: %v", err)
    }

    var commentData struct {
        CommentContent string `json:"commentCont"`
        PostID         int    `json:"postID"`
    }

    if err := json.NewDecoder(r.Body).Decode(&commentData); err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Invalid request format",
        })
        return fmt.Errorf("Invalid request format: %v", err)
    }

    comContent := strings.TrimSpace(commentData.CommentContent)
    if comContent == "" {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Comment content cannot be empty",
        })
        return fmt.Errorf("Comment content cannot be empty")
    }

    userID := session.UserID
    user, err := GetUserByID(db, userID)
    if err != nil {
        log.Printf("Error getting user info: %v", err)
    }

    comment := &Comment{
        UserID:         userID,
        PostID:         commentData.PostID,
        CommentContent: comContent,
        CreatedAt:      time.Now(),
        Username:       user.NickName,
    }

    commentID, err := InsertComment(comment, db)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Error creating comment",
        })
        return err
    }

    newCommentMessage := Message{
        Type: "new_comment",
        Content: map[string]interface{}{
            "comment": map[string]interface{}{
                "CommentID":      commentID,
                "PostID":         comment.PostID,
                "UserID":         comment.UserID,
                "CommentContent": comment.CommentContent,
                "CreatedAt":      comment.CreatedAt,
                "Username":       comment.Username,
                "LikeCount":      0,
                "DislikeCount":   0,
            },
        },
    }
    BroadcastToAll(newCommentMessage)

    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "message": "Comment added successfully",
        "comment": map[string]interface{}{
            "commentId": commentID,
            "postId": comment.PostID,
            "userId": comment.UserID,
            "content": comment.CommentContent,
            "createdAt": comment.CreatedAt,
            "username": comment.Username,
            "likeCount": 0,
            "dislikeCount": 0,
        },
    })
    return nil
}

func InsertComment(comment *Comment, db *sql.DB) (int64, error) {
    stmt, err := db.Prepare("INSERT INTO comments (user_id, post_id, comment_content, comment_created_at) VALUES (?, ?, ?, ?)")
    if err != nil {
        return 0, err
    }
    defer stmt.Close()

    result, err := stmt.Exec(comment.UserID, comment.PostID, comment.CommentContent, comment.CreatedAt)
    if err != nil {
        return 0, err
    }
    return result.LastInsertId()
}

func GetCommentsByPostID(postID int, db *sql.DB) ([]map[string]interface{}, error) {
    query := `
        SELECT c.comment_id, c.user_id, c.comment_content, c.comment_created_at, u.nickname,
               (SELECT COUNT(*) FROM comment_likes WHERE comment_id = c.comment_id) as like_count,
               (SELECT COUNT(*) FROM comment_dislikes WHERE comment_id = c.comment_id) as dislike_count
        FROM comments c
        JOIN users u ON c.user_id = u.user_id
        WHERE c.post_id = ?
    `
    rows, err := db.Query(query, postID)
    if err != nil {
        return nil, err
    }
    defer rows.Close()

    var comments []map[string]interface{}

    for rows.Next() {
        var commentID, userID, likeCount, dislikeCount int
        var commentContent, userNickname string
        var createdAtStr string

        if err := rows.Scan(&commentID, &userID, &commentContent, &createdAtStr, &userNickname, &likeCount, &dislikeCount); err != nil {
            return nil, err
        }
        
        createdAt, err := time.Parse(time.RFC3339, createdAtStr)
        if err != nil {
            return nil, err
        }

        // Structure each comment as a map for JSON output
        comments = append(comments, map[string]interface{}{
            "commentId":      commentID,
            "userId":         userID,
            "username":       userNickname,
            "commentContent": commentContent, // Use 'commentContent' to match frontend expectations
            "createdAt":      createdAt,
            "likeCount":      likeCount,
            "dislikeCount":   dislikeCount,
        })
    }

    return comments, nil
}

func GetComments(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")
    
    postID, err := strconv.Atoi(r.URL.Query().Get("postID"))
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Invalid post ID",
        })
        return
    }

    comments, err := GetCommentsByPostID(postID, db)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Error fetching comments",
        })
        return
    }

    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "comments": comments,
    })
}
