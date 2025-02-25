package forum

import (
    "database/sql"
    "encoding/json"
    "log"
    "net/http"
    "strings"
    "time"
)

func CreateGroupPost(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")
    
    if r.Method != http.MethodPost {
        log.Printf("Invalid method %s for create group post", r.Method)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Method not allowed",
        })
        return
    }

    session, err := GetSession(r, db)
    if err != nil {
        log.Printf("Unauthorized attempt to create group post: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Unauthorized",
        })
        return
    }

    var postData struct {
        GroupID int    `json:"groupId"`
        Content string `json:"content"`
    }

    if err := json.NewDecoder(r.Body).Decode(&postData); err != nil {
        log.Printf("Error decoding group post data: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Invalid request format",
        })
        return
    }

    var isMember bool
    err = db.QueryRow(
        "SELECT EXISTS(SELECT 1 FROM group_memberships WHERE group_id = ? AND user_id = ? AND status = 'accepted')",
        postData.GroupID, session.UserID,
    ).Scan(&isMember)

    if err != nil || !isMember {
        log.Printf("User %d attempted to post in group %d without membership", session.UserID, postData.GroupID)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "You must be a member of this group to post",
        })
        return
    }

    postContent := strings.TrimSpace(postData.Content)
    if postContent == "" {
        log.Printf("Empty post content attempted")
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Post content cannot be empty",
        })
        return
    }

    result, err := db.Exec(
        "INSERT INTO group_posts (group_id, user_id, content, created_at) VALUES (?, ?, ?, ?)",
        postData.GroupID, session.UserID, postContent, time.Now(),
    )
    if err != nil {
        log.Printf("Error creating group post: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Failed to create post",
        })
        return
    }

    postID, _ := result.LastInsertId()
    log.Printf("New group post created: ID %d in group %d by user %d", postID, postData.GroupID, session.UserID)

    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "postId": postID,
        "message": "Post created successfully",
    })
}

func GetGroupPosts(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")

    groupID := r.URL.Query().Get("groupId")
    if groupID == "" {
        log.Printf("No group ID provided for fetching posts")
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Group ID is required",
        })
        return
    }

    session, err := GetSession(r, db)
    if err != nil {
        log.Printf("Unauthorized attempt to view group posts: %v", err)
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
        log.Printf("User %d attempted to view posts in group %s without membership", session.UserID, groupID)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "You must be a member of this group to view posts",
        })
        return
    }

    rows, err := db.Query(`
        SELECT gp.post_id, gp.user_id, gp.content, gp.created_at, u.nickname as username
        FROM group_posts gp
        JOIN users u ON gp.user_id = u.user_id
        WHERE gp.group_id = ?
        ORDER BY gp.created_at DESC
    `, groupID)
    if err != nil {
        log.Printf("Error fetching group posts: %v", err)
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Failed to fetch posts",
        })
        return
    }
    defer rows.Close()

    var posts []map[string]interface{}
    for rows.Next() {
        var post struct {
            PostID    int
            UserID    int
            Content   string
            CreatedAt time.Time
            Username  string
        }
        
        if err := rows.Scan(&post.PostID, &post.UserID, &post.Content, &post.CreatedAt, &post.Username); err != nil {
            log.Printf("Error scanning group post: %v", err)
            continue
        }

        posts = append(posts, map[string]interface{}{
            "postId":    post.PostID,
            "userId":    post.UserID,
            "content":   post.Content,
            "created_at": post.CreatedAt,
            "username":  post.Username,
        })
    }

    log.Printf("Fetched %d posts for group %s", len(posts), groupID)
    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "posts":   posts,
    })
}
