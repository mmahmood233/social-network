package forum

import (
    "net/http"
    "strings"
    "time"
    "log"
    "database/sql"
    // "encoding/json"
    "fmt"
)

func CreatePost(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    if r.Method != http.MethodPost {
        http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
        return
    }

    sessionObj, err := GetSession(r, db)
    if err != nil {
        http.Error(w, "Unauthorized", http.StatusUnauthorized)
        return
    }

    postContent := strings.TrimSpace(r.FormValue("postCont"))
    categories := r.Form["catCont"]
    if len(categories) == 0 {
        categories = []string{"General"} // Set default category
    }


    if postContent == "" {
        http.Error(w, "No post content", http.StatusBadRequest)
        return
    }

    // Create a new Post struct
    post := &Post{
        UserID:      sessionObj.UserID,
        PostContent: postContent,
        CreatedAt:   time.Now(),
    }

    // Insert the post into the database
    lastInsertID, err := InsertPost(post, db)
    if err != nil {
        log.Printf("Error inserting post: %v", err)
        http.Error(w, "Error creating post", http.StatusInternalServerError)
        return
    }

    log.Printf("New post created - ID: %d, Content: %s, Categories: %v", lastInsertID, postContent, categories)

    // Insert category for the post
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
    http.Error(w, "Error creating post", http.StatusInternalServerError)
    return
}


    // After successfully creating a post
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


    w.WriteHeader(http.StatusCreated)
    w.Write([]byte("Post created successfully"))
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

func GetPosts(db *sql.DB) (string, error) {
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
        return "", err
    }
    defer rows.Close()

    var postsHTML strings.Builder

    for rows.Next() {
        var p Post
        var u User
        var createdAtStr string
        if err := rows.Scan(&p.PostID, &p.UserID, &p.PostContent, &createdAtStr, &u.NickName, &p.LikeCount, &p.DislikeCount); err != nil {
            return "", err
        }
        createdAt, err := time.Parse(time.RFC3339, createdAtStr)
        if err != nil {
            return "", err
        }
        p.CreatedAt = createdAt

        categories, err := GetCategoriesByPostID(p.PostID, db)
        if err != nil {
            return "", err
        }
        if len(categories) == 0 {
            categories = append(categories, Category{CatName: "None"})
        }

        categoryNames := make([]string, len(categories))
        for i, cat := range categories {
            categoryNames[i] = cat.CatName
        }

        comments, err := GetCommentsByPostID(p.PostID, db)
        if err != nil {
            return "", err
        }

        // Format the date consistently
        formattedDate := p.CreatedAt.Format("02-01-2006, 15:04:05")

        postsHTML.WriteString(fmt.Sprintf(`
        <div class="post" data-id="%d">
            <h3>Created By: %s</h3>
            <p>Post Content: %s</p>
            <small>Categories: %s</small>
            <br>
            <small>Created at: %s</small>
            <button class="like-post" data-post-id="%d">Like (%d)</button>
            <button class="dislike-post" data-post-id="%d">Dislike (%d)</button>
            <div class="comments">
        `, p.PostID, u.NickName, p.PostContent, strings.Join(categoryNames, ", "), formattedDate, p.PostID, p.LikeCount, p.PostID, p.DislikeCount))
    
    for _, comment := range comments {
        postsHTML.WriteString(fmt.Sprintf(`
            <div class="comment" data-id="%d">
                <h4>Commented By %s</h4>
                <p>Comment Content: %s</p>
                <small> Created at: %s</small>
                <button class="like-comment" data-comment-id="%d">Like (%d)</button>
                <button class="dislike-comment" data-comment-id="%d">Dislike (%d)</button>
            </div>
        `, comment.CommentID, comment.UserNickname, comment.CommentContent, comment.CreatedAt.Format("2006-01-02 15:04:05"), comment.CommentID, comment.LikeCount, comment.CommentID, comment.DislikeCount))
    }
    

        postsHTML.WriteString(`
                </div>
                <form class="comment-form">
                    <input type="text" name="comment" placeholder="Add a comment" required id="commentContent" maxlength="10000">
                    <button type="submit">Comment</button>
                </form>
            </div>
        `)
    }

    if err := rows.Err(); err != nil {
        return "", err
    }

    return postsHTML.String(), nil
}
