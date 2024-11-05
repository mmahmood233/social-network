package forum

import (
    "net/http"
    "strings"
    "time"
    "log"
    "database/sql"
    "encoding/json"
    // "fmt"
)

func CreatePost(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")
    
    if r.Method != http.MethodPost {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Method not allowed",
        })
        return
    }

    sessionObj, err := GetSession(r, db)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Unauthorized",
        })
        return
    }

    var postData struct {
        Content    string   `json:"postCont"`
        Categories []string `json:"catCont"`
    }

    if err := json.NewDecoder(r.Body).Decode(&postData); err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Invalid request format",
        })
        return
    }

    postContent := strings.TrimSpace(postData.Content)
    categories := postData.Categories
    if len(categories) == 0 {
        categories = []string{"General"}
    }

    if postContent == "" {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "No post content",
        })
        return
    }

    post := &Post{
        UserID:      sessionObj.UserID,
        PostContent: postContent,
        CreatedAt:   time.Now(),
    }

    lastInsertID, err := InsertPost(post, db)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Error creating post",
        })
        return
    }

    for _, category := range categories {
        postCategory := &PostCategory{
            PostID:     int(lastInsertID),
            CategoryID: getCategoryID(category, db),
        }
        err = InsertPostCategory(postCategory, db)
        if err != nil {
            log.Printf("Error inserting post category: %v", err)
        }
    }
    
    user, err := GetUserByID(db, post.UserID)
    if err != nil {
        log.Printf("Error getting user info: %v", err)
    }

    newPostMessage := Message{
        Type: "new_post",
        Content: map[string]interface{}{
            "post": map[string]interface{}{
                "PostID":      lastInsertID,
                "UserID":      post.UserID,
                "PostContent": post.PostContent,
                "CreatedAt":   post.CreatedAt,
                "UserNickname": user.NickName,
                "Categories":  categories,
                "LikeCount":   0,
                "DislikeCount": 0,
            },
        },
    }
    
    BroadcastToAll(newPostMessage)

    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "postId": lastInsertID,
        "message": "Post created successfully",
    })
}

func InsertPost(post *Post, db *sql.DB) (int64, error) {
    stmt, err := db.Prepare("INSERT INTO posts (user_id, post_content, post_created_at) VALUES (?, ?, ?)")
    if err != nil {
        return 0, err
    }
    defer stmt.Close()

    result, err := stmt.Exec(post.UserID, post.PostContent, post.CreatedAt)
    if err != nil {
        return 0, err
    }

    return result.LastInsertId()
}

func GetPosts(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")

    query := `
        SELECT p.post_id, p.user_id, p.post_content, p.post_created_at, u.nickname,
               (SELECT COUNT(*) FROM post_likes WHERE post_id = p.post_id) as like_count,
               (SELECT COUNT(*) FROM post_dislikes WHERE post_id = p.post_id) as dislike_count
        FROM posts p
        JOIN users u ON p.user_id = u.user_id
        ORDER BY p.post_created_at DESC
    `

    rows, err := db.Query(query)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Error fetching posts",
        })
        return
    }
    defer rows.Close()

    var posts []map[string]interface{}

    for rows.Next() {
        var p Post
        var u User
        var createdAtStr string
        if err := rows.Scan(&p.PostID, &p.UserID, &p.PostContent, &createdAtStr, &u.NickName, &p.LikeCount, &p.DislikeCount); err != nil {
            continue
        }

        createdAt, _ := time.Parse(time.RFC3339, createdAtStr)
        p.CreatedAt = createdAt

        categories, err := GetCategoriesByPostID(p.PostID, db)
        if err != nil {
            categories = []Category{{CatName: "None"}}
        }

        categoryNames := make([]string, len(categories))
        for i, cat := range categories {
            categoryNames[i] = cat.CatName
        }

        posts = append(posts, map[string]interface{}{
            "postId": p.PostID,
            "userId": p.UserID,
            "content": p.PostContent,
            "createdAt": p.CreatedAt,
            "username": u.NickName,
            "categories": categoryNames,
            "likeCount": p.LikeCount,
            "dislikeCount": p.DislikeCount,
        })
    }

    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "posts": posts,
    })
}
