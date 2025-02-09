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

    // Get user from session
    session, err := GetSession(r, db)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Unauthorized",
        })
        return fmt.Errorf("Unauthorized: %v", err)
    }

    var data struct {
        PostID  string `json:"postId"`
        Content string `json:"content"`
    }

    if err := json.NewDecoder(r.Body).Decode(&data); err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Invalid request format",
        })
        return fmt.Errorf("Invalid request format: %v", err)
    }

    content := strings.TrimSpace(data.Content)
    if content == "" {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Comment content cannot be empty",
        })
        return fmt.Errorf("Comment content cannot be empty")
    }

    postID, err := strconv.Atoi(data.PostID)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Invalid post ID",
        })
        return fmt.Errorf("Invalid post ID: %v", err)
    }

    // Get user info
    user, err := GetUserByID(db, session.UserID)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Failed to get user info",
        })
        return fmt.Errorf("Failed to get user info: %v", err)
    }

    // Insert comment
    result, err := db.Exec(`
        INSERT INTO comments (post_id, user_id, content, created_at)
        VALUES (?, ?, ?, CURRENT_TIMESTAMP)
    `, postID, session.UserID, content)

    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Failed to create comment",
        })
        return fmt.Errorf("Failed to create comment: %v", err)
    }

    commentID, _ := result.LastInsertId()

    // Get the newly created comment with user info
    var comment struct {
        CommentID int    `json:"commentId"`
        UserID    int    `json:"userId"`
        Content   string `json:"content"`
        CreatedAt string `json:"createdAt"`
        Username  string `json:"username"`
        Avatar    string `json:"avatar"`
    }

    err = db.QueryRow(`
        SELECT c.comment_id, c.user_id, c.content, c.created_at,
               u.nickname, u.avatar
        FROM comments c
        JOIN users u ON c.user_id = u.user_id
        WHERE c.comment_id = ?
    `, commentID).Scan(
        &comment.CommentID,
        &comment.UserID,
        &comment.Content,
        &comment.CreatedAt,
        &comment.Username,
        &comment.Avatar,
    )

    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Failed to get comment details",
        })
        return fmt.Errorf("Failed to get comment details: %v", err)
    }

    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "comment": comment,
    })
    return nil
}

func GetCommentsByPostID(postID int, db *sql.DB) ([]map[string]interface{}, error) {
    query := `
        SELECT c.comment_id, c.user_id, c.content, c.created_at, u.nickname, u.avatar
        FROM comments c
        JOIN users u ON c.user_id = u.user_id
        WHERE c.post_id = ?
        ORDER BY c.created_at DESC
    `
    rows, err := db.Query(query, postID)
    if err != nil {
        return nil, err
    }
    defer rows.Close()

    var comments []map[string]interface{}

    for rows.Next() {
        var comment struct {
            CommentID int    `json:"commentId"`
            UserID    int    `json:"userId"`
            Content   string `json:"content"`
            CreatedAt string `json:"createdAt"`
            Username  string `json:"username"`
            Avatar    string `json:"avatar"`
        }

        if err := rows.Scan(
            &comment.CommentID,
            &comment.UserID,
            &comment.Content,
            &comment.CreatedAt,
            &comment.Username,
            &comment.Avatar,
        ); err != nil {
            return nil, err
        }

        comments = append(comments, map[string]interface{}{
            "commentId":  comment.CommentID,
            "userId":     comment.UserID,
            "content":    comment.Content,
            "createdAt":  comment.CreatedAt,
            "username":   comment.Username,
            "avatar":     comment.Avatar,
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
