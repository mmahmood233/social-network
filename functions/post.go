package forum

import (
    "net/http"
    "strings"
    "time"
    "log"
    "database/sql"
    "encoding/json"
    "strconv"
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
        Content      string   `json:"postCont"`
        Categories   []string `json:"catCont"`
        PrivacyLevel string   `json:"privacyLevel"`
    }

    if err := json.NewDecoder(r.Body).Decode(&postData); err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Invalid request format",
        })
        return
    }

    postContent := strings.TrimSpace(postData.Content)
    if postContent == "" {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "No post content",
        })
        return
    }

    // Set default privacy level to public if not provided
    if postData.PrivacyLevel == "" {
        postData.PrivacyLevel = "public"
    }

    post := &Post{
        UserID:       sessionObj.UserID,
        PostContent:  postContent,
        CreatedAt:    time.Now(),
        PrivacyLevel: postData.PrivacyLevel,
    }

    lastInsertID, err := InsertPost(post, db)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error": "Error creating post",
        })
        return
    }

    // Handle categories as before
    for _, category := range postData.Categories {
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
                "PostID":        lastInsertID,
                "UserID":        post.UserID,
                "PostContent":   post.PostContent,
                "CreatedAt":     post.CreatedAt,
                "UserNickname":  user.NickName,
                "Categories":    postData.Categories,
                "LikeCount":     0,
                "DislikeCount":  0,
                "PrivacyLevel":  post.PrivacyLevel,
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
    stmt, err := db.Prepare("INSERT INTO posts (user_id, post_content, post_created_at, privacy_level) VALUES (?, ?, ?, ?)")
    if err != nil {
        return 0, err
    }
    defer stmt.Close()

    result, err := stmt.Exec(post.UserID, post.PostContent, post.CreatedAt, post.PrivacyLevel)
    if err != nil {
        return 0, err
    }

    return result.LastInsertId()
}

func GetPosts(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")

    requesterID := r.URL.Query().Get("requesterId") // ID of the user requesting the posts

    query := `
        SELECT p.post_id, p.user_id, p.post_content, p.post_created_at, u.nickname, p.privacy_level,
               (SELECT COUNT(*) FROM post_likes WHERE post_id = p.post_id) as like_count,
               (SELECT COUNT(*) FROM post_dislikes WHERE post_id = p.post_id) as dislike_count
        FROM posts p
        JOIN users u ON p.user_id = u.user_id
        WHERE 
            p.privacy_level = 'public' OR
            (p.privacy_level = 'private' AND EXISTS (
                SELECT 1 FROM followers WHERE follower_id = ? AND followed_id = p.user_id AND status = 'accepted'
            )) OR
            (p.privacy_level = 'almost_private' AND p.user_id = ?)
        ORDER BY p.post_created_at DESC
    `

    rows, err := db.Query(query, requesterID, requesterID)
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
        var privacyLevel string
        if err := rows.Scan(&p.PostID, &p.UserID, &p.PostContent, &p.CreatedAt, &u.NickName, &privacyLevel, &p.LikeCount, &p.DislikeCount); err != nil {
            continue
        }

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
            "privacyLevel": privacyLevel,
        })
    }

    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "posts": posts,
    })
}

func GetLikedPosts(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    w.Header().Set("Content-Type", "application/json")

    // Get user ID from URL path
    pathParts := strings.Split(r.URL.Path, "/")
    if len(pathParts) < 4 {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Invalid URL format",
        })
        return
    }
    userIDStr := pathParts[len(pathParts)-1]
    userID, err := strconv.Atoi(userIDStr)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Invalid user ID",
        })
        return
    }

    // Get all posts that the user has liked
    query := `
        SELECT p.post_id, p.user_id, p.post_content, p.post_created_at, p.privacy_level
        FROM posts p
        INNER JOIN post_likes pl ON p.post_id = pl.post_id
        WHERE pl.user_id = ? AND pl.post_is_like = true
        ORDER BY p.post_created_at DESC
    `

    rows, err := db.Query(query, userID)
    if err != nil {
        json.NewEncoder(w).Encode(map[string]interface{}{
            "success": false,
            "error":   "Failed to fetch liked posts",
        })
        return
    }
    defer rows.Close()

    var posts []map[string]interface{}
    for rows.Next() {
        var post Post
        err := rows.Scan(&post.PostID, &post.UserID, &post.CreatedAt, &post.PrivacyLevel)
        if err != nil {
            continue
        }

        // Get user info for the post
        var username string
        err = db.QueryRow("SELECT nickname FROM users WHERE user_id = ?", post.UserID).Scan(&username)
        if err != nil {
            username = "Unknown User"
        }

        // Get like and dislike counts
        var likeCount, dislikeCount int
        err = db.QueryRow("SELECT COUNT(*) FROM post_likes WHERE post_id = ?", post.PostID).Scan(&likeCount)
        if err != nil {
            likeCount = 0
        }
        err = db.QueryRow("SELECT COUNT(*) FROM post_dislikes WHERE post_id = ?", post.PostID).Scan(&dislikeCount)
        if err != nil {
            dislikeCount = 0
        }

        // Check if current user has liked/disliked the post
        var hasLiked, hasDisliked bool
        err = db.QueryRow("SELECT EXISTS(SELECT 1 FROM post_likes WHERE user_id = ? AND post_id = ?)", userID, post.PostID).Scan(&hasLiked)
        if err != nil {
            hasLiked = false
        }
        err = db.QueryRow("SELECT EXISTS(SELECT 1 FROM post_dislikes WHERE user_id = ? AND post_id = ?)", userID, post.PostID).Scan(&hasDisliked)
        if err != nil {
            hasDisliked = false
        }

        postMap := map[string]interface{}{
            "post_id":         post.PostID,
            "user_id":         post.UserID,
            "username":        username,
            // "post_content":    post.Content,
            "post_created_at": post.CreatedAt,
            "privacy_level":   post.PrivacyLevel,
            "like_count":      likeCount,
            "dislike_count":   dislikeCount,
            "has_liked":       hasLiked,
            "has_disliked":    hasDisliked,
        }
        posts = append(posts, postMap)
    }

    json.NewEncoder(w).Encode(map[string]interface{}{
        "success": true,
        "posts":   posts,
    })
}