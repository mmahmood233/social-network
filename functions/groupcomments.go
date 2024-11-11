package forum

import (
    "database/sql"
    "encoding/json"
    "log"
    "net/http"
    "strings"
    "time"
)

func CreateGroupComment(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")
    
    if r.Method != http.MethodPost {
        log.Printf("Invalid method %s for create group comment", r.Method)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Method not allowed",
        })
        return
    }

    session, err := GetSession(r, db)
    if err != nil {
        log.Printf("Unauthorized attempt to create group comment: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Unauthorized",
        })
        return
    }

    var commentData struct {
        PostID  int    `json:"postId"`
        Content string `json:"content"`
        GroupID int    `json:"groupId"`
    }

    if err := json.NewDecoder(r.Body).Decode(&commentData); err != nil {
        log.Printf("Error decoding group comment data: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Invalid request format",
        })
        return
    }

    var isMember bool
    err = db.QueryRow(
        "SELECT EXISTS(SELECT 1 FROM group_memberships WHERE group_id = ? AND user_id = ? AND status = 'accepted')",
        commentData.GroupID, session.UserID,
    ).Scan(&isMember)

    if err != nil || !isMember {
        log.Printf("User %d attempted to comment in group %d without membership", session.UserID, commentData.GroupID)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "You must be a member of this group to comment",
        })
        return
    }

    commentContent := strings.TrimSpace(commentData.Content)
    if commentContent == "" {
        log.Printf("Empty comment content attempted")
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Comment content cannot be empty",
        })
        return
    }

    result, err := db.Exec(
        "INSERT INTO group_comments (post_id, user_id, content, created_at) VALUES (?, ?, ?, ?)",
        commentData.PostID, session.UserID, commentContent, time.Now(),
    )
    if err != nil {
        log.Printf("Error creating group comment: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Failed to create comment",
        })
        return
    }

    commentID, _ := result.LastInsertId()
    log.Printf("New group comment created: ID %d on post %d by user %d", commentID, commentData.PostID, session.UserID)

    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "commentId": commentID,
        "message": "Comment created successfully",
    })
}

func GetGroupComments(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")

    postID := r.URL.Query().Get("postId")
    groupID := r.URL.Query().Get("groupId")
    if postID == "" || groupID == "" {
        log.Printf("Missing post ID or group ID for fetching comments")
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Post ID and Group ID are required",
        })
        return
    }

    session, err := GetSession(r, db)
    if err != nil {
        log.Printf("Unauthorized attempt to view group comments: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Unauthorized",
        })
        return
    }

    var isMember bool
    err = db.QueryRow(
        "SELECT EXISTS(SELECT 1 FROM group_memberships WHERE group_id = ? AND user_id = ? AND status = 'accepted')",
        groupID, session.UserID,
    ).Scan(&isMember)

    if err != nil || !isMember {
        log.Printf("User %d attempted to view comments in group %s without membership", session.UserID, groupID)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "You must be a member of this group to view comments",
        })
        return
    }

    rows, err := db.Query(`
        SELECT gc.comment_id, gc.user_id, gc.content, gc.created_at, u.nickname
        FROM group_comments gc
        JOIN users u ON gc.user_id = u.user_id
        WHERE gc.post_id = ?
        ORDER BY gc.created_at ASC
    `, postID)
    if err != nil {
        log.Printf("Error fetching group comments: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Failed to fetch comments",
        })
        return
    }
    defer rows.Close()

    var comments []map[string]interface{}
    for rows.Next() {
        var comment struct {
            CommentID int
            UserID    int
            Content   string
            CreatedAt time.Time
            Username  string
        }
        
        if err := rows.Scan(&comment.CommentID, &comment.UserID, &comment.Content, &comment.CreatedAt, &comment.Username); err != nil {
            log.Printf("Error scanning group comment: %v", err)
            continue
        }

        comments = append(comments, map[string]interface{}{
            "commentId": comment.CommentID,
            "userId":    comment.UserID,
            "content":   comment.Content,
            "createdAt": comment.CreatedAt,
            "username":  comment.Username,
        })
    }

    log.Printf("Fetched %d comments for post %s in group %s", len(comments), postID, groupID)
    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "comments": comments,
    })
}
