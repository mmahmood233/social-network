package forum

import (
    "net/http"
    "strconv"
    "strings"
    "time"
    "log"
    "html"
    "database/sql"
    "fmt"
)

func CreateComment(w http.ResponseWriter, r *http.Request, db *sql.DB) error {
    if r.Method != http.MethodPost {
        http.Error(w, "Invalid request method", http.StatusMethodNotAllowed)
        return fmt.Errorf("Invalid request method")
    }

    session, err := GetSession(r, db)
    if err != nil {
        http.Error(w, "Unauthorized", http.StatusUnauthorized)
        return fmt.Errorf("Unauthorized: %v", err)
    }

    userID := session.UserID

    comContent := strings.TrimSpace(r.FormValue("commentCont"))
    if comContent == "" {
        http.Error(w, "Comment content cannot be empty", http.StatusBadRequest)
        return fmt.Errorf("Comment content cannot be empty")
    }

    postID := r.URL.Query().Get("postID")
    postIDInt, err := strconv.Atoi(postID)
    if err != nil {
        http.Error(w, "Invalid post ID", http.StatusBadRequest)
        return fmt.Errorf("Invalid post ID: %v", err)
    }

    user, err := GetUserByID(db, userID)
    if err != nil {
        log.Printf("Error getting user info: %v", err)
    } else {
        log.Printf("New comment added - User: %s (ID: %d), Post ID: %d, Content: %s", user.NickName, userID, postIDInt, comContent)
    }

    comment := &Comment{
        UserID:         userID,
        PostID:         postIDInt,
        CommentContent: comContent,
        CreatedAt:      time.Now(),
        Username:       user.NickName,
    }

    commentID, err := InsertComment(comment, db)
    if err != nil {
        http.Error(w, "Error creating comment", http.StatusInternalServerError)
        return err
    }

    // After successfully adding a comment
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

    w.Header().Set("Content-Type", "application/json")
    w.WriteHeader(http.StatusCreated)
    w.Write([]byte(`{"message": "Comment added successfully"}`))   
     return nil
}

// InsertComment inserts a new comment into the database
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


func GetCommentsByPostID(postID int, db *sql.DB) ([]struct {
    Comment
    UserNickname string
}, error) {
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

    var comments []struct {
        Comment
        UserNickname string
    }

    for rows.Next() {
        var c Comment
        var userNickname string
        var createdAtStr string
        if err := rows.Scan(&c.CommentID, &c.UserID, &c.CommentContent, &createdAtStr, &userNickname, &c.LikeCount, &c.DislikeCount); err != nil {
            return nil, err
        }
        createdAt, err := time.Parse(time.RFC3339, createdAtStr)
        if err != nil {
            return nil, err
        }
        c.CreatedAt = createdAt

        comments = append(comments, struct {
            Comment
            UserNickname string
        }{c, userNickname})
    }

    if err := rows.Err(); err != nil {
        return nil, err
    }

    return comments, nil
}

func GetComments(w http.ResponseWriter, r *http.Request, db *sql.DB) {
    postID, err := strconv.Atoi(r.URL.Query().Get("postID"))
    if err != nil {
        http.Error(w, "Invalid post ID", http.StatusBadRequest)
        return
    }

    comments, err := GetCommentsByPostID(postID, db)
    if err != nil {
        http.Error(w, "Error fetching comments", http.StatusInternalServerError)
        return
    }

    var commentsHTML strings.Builder
    for _, comment := range comments {
        formattedDate := comment.CreatedAt.Format("02-01-2006 15:04:05")
        commentsHTML.WriteString(fmt.Sprintf(`
            <div class="comment" data-id="%d">
                <h4>Commented By %s</h4>
                <pre class="comment-content"> Comment Content: %s</pre><br>
                <small>Created at: %s</small>
                <button class="like-comment" data-comment-id="%d">Like (%d)</button>
                <button class="dislike-comment" data-comment-id="%d">Dislike (%d)</button>
            </div>
        `, comment.CommentID, html.EscapeString(comment.UserNickname), html.EscapeString(comment.CommentContent), formattedDate, comment.CommentID, comment.LikeCount, comment.CommentID, comment.DislikeCount))
    }

    w.Header().Set("Content-Type", "text/html")
    w.Write([]byte(commentsHTML.String()))
}
