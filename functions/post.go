package forum

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"strings"
	"time"
)

func CreatePost(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != http.MethodPost {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Method not allowed",
		})
		return
	}

	sessionObj, err := GetSession(r, db)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Unauthorized",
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
			"error":   "Invalid request format",
		})
		return
	}

	postContent := strings.TrimSpace(postData.Content)
	if postContent == "" {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "No post content",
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
			"error":   "Error creating post",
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
				"PostID":      lastInsertID,
				"UserID":      post.UserID,
				"PostContent": post.PostContent,
				"CreatedAt":   post.CreatedAt,
				"Username":    user.NickName,
				"Avatar":      user.Avatar,
			},
		},
	}

	BroadcastToAll(newPostMessage)

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"message": "Post created successfully",
		"postId":  lastInsertID,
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
        WITH post_images_latest AS (
            SELECT pi.post_id, pi.image_path
            FROM post_images pi
            INNER JOIN (
                SELECT post_id, MAX(created_at) as max_created_at
                FROM post_images
                GROUP BY post_id
            ) latest ON pi.post_id = latest.post_id AND pi.created_at = latest.max_created_at
        )
        SELECT 
            p.post_id, 
            p.user_id, 
            p.post_content, 
            p.post_created_at, 
            p.privacy_level,
            u.nickname,
            u.avatar,
            COALESCE(pl.like_count, 0) as like_count,
            COALESCE(pd.dislike_count, 0) as dislike_count,
            COALESCE(pi.image_path, '') as image_path,
            COALESCE(ul.has_liked, false) as user_liked,
            COALESCE(ud.has_disliked, false) as user_disliked
        FROM posts p
        JOIN users u ON p.user_id = u.user_id
        LEFT JOIN (
            SELECT post_id, COUNT(*) as like_count
            FROM post_likes
            GROUP BY post_id
        ) pl ON p.post_id = pl.post_id
        LEFT JOIN (
            SELECT post_id, COUNT(*) as dislike_count
            FROM post_dislikes
            GROUP BY post_id
        ) pd ON p.post_id = pd.post_id
        LEFT JOIN post_images_latest pi ON p.post_id = pi.post_id
        LEFT JOIN (
            SELECT post_id, true as has_liked 
            FROM post_likes 
            WHERE user_id = ?
        ) ul ON p.post_id = ul.post_id
        LEFT JOIN (
            SELECT post_id, true as has_disliked 
            FROM post_dislikes 
            WHERE user_id = ?
        ) ud ON p.post_id = ud.post_id
        WHERE 
            p.privacy_level = 'public'
            OR (p.privacy_level = 'private' AND EXISTS (
                SELECT 1 FROM post_privacy_users 
                WHERE post_id = p.post_id AND allowed_user_id = ?
            ))
            OR (p.privacy_level = 'almost-private' AND EXISTS (
                SELECT 1 FROM followers 
                WHERE followed_id = p.user_id AND follower_id = ? AND status = 'accepted'
            ))
            OR p.user_id = ?  -- User can always see their own posts
        ORDER BY p.post_created_at DESC
    `

	rows, err := db.Query(query, requesterID, requesterID, requesterID, requesterID, requesterID)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Error fetching posts: " + err.Error(),
		})
		return
	}
	defer rows.Close()

	var posts []map[string]interface{}

	for rows.Next() {
		var p Post
		var u User
		var imagePath string
		var userLiked, userDisliked bool
		if err := rows.Scan(
			&p.PostID,
			&p.UserID,
			&p.PostContent,
			&p.CreatedAt,
			&p.PrivacyLevel,
			&u.NickName,
			&u.Avatar,
			&p.LikeCount,
			&p.DislikeCount,
			&imagePath,
			&userLiked,
			&userDisliked,
		); err != nil {
			log.Printf("Error scanning post: %v", err)
			continue
		}

		post := map[string]interface{}{
			"post_id":         p.PostID,
			"user_id":         p.UserID,
			"post_content":    p.PostContent,
			"post_created_at": p.CreatedAt,
			"nickname":        u.NickName,
			"avatar":          u.Avatar,
			"like_count":      p.LikeCount,
			"dislike_count":   p.DislikeCount,
			"privacy_level":   p.PrivacyLevel,
			"user_liked":      userLiked,
			"user_disliked":   userDisliked,
		}

		if imagePath != "" {
			post["image_path"] = imagePath
		}

		posts = append(posts, post)
	}

	if err = rows.Err(); err != nil {
		log.Printf("Error iterating posts: %v", err)
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"posts":   posts,
	})
}

func HandlePostImageUpload(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != http.MethodPost {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Method not allowed",
		})
		return
	}

	// Check session
	_, err := GetSession(r, db)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

	// Parse multipart form
	err = r.ParseMultipartForm(10 << 20) // 10 MB max
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to parse form",
		})
		return
	}

	// Get post ID
	postIDStr := r.FormValue("postId")
	if postIDStr == "" {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Post ID is required",
		})
		return
	}

	// Get the file from form data
	file, handler, err := r.FormFile("image")
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to get file",
		})
		return
	}
	defer file.Close()

	// Create uploads directory if it doesn't exist
	err = os.MkdirAll("uploads/posts", 0755)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to create upload directory",
		})
		return
	}

	// Create unique filename
	filename := fmt.Sprintf("%d_%s", time.Now().UnixNano(), handler.Filename)
	filepath := fmt.Sprintf("uploads/posts/%s", filename)
	dbPath := fmt.Sprintf("uploads/posts/%s", filename)

	// Create the file
	dst, err := os.Create(filepath)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to create file",
		})
		return
	}
	defer dst.Close()

	// Copy the uploaded file to the created file on the filesystem
	if _, err := io.Copy(dst, file); err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to save file",
		})
		return
	}

	// Save image info to database
	_, err = db.Exec(`
        INSERT INTO post_images (post_id, image_path, created_at)
        VALUES (?, ?, datetime('now'))
    `, postIDStr, dbPath)

	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to save image info to database",
		})
		return
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success":  true,
		"filepath": filepath,
	})
}

// GetUserPosts handles fetching posts for a specific user
func GetUserPosts(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != http.MethodGet {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Method not allowed",
		})
		return
	}

	// Get user ID from URL path
	userID := r.URL.Query().Get("userId")
	if userID == "" {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "User ID is required",
		})
		return
	}

	// Get session to check if the requester is authorized
	session, err := GetSession(r, db)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

	// Check if the requester is viewing their own profile
	isOwnProfile := fmt.Sprintf("%d", session.UserID) == userID

	// Check follow status if not viewing own profile
	var followStatus string
	if !isOwnProfile {
		var status sql.NullString
		err := db.QueryRow(`
            SELECT status 
            FROM followers 
            WHERE follower_id = ? AND followed_id = ?
        `, session.UserID, userID).Scan(&status)
		
		if err != nil && err != sql.ErrNoRows {
			log.Printf("Error checking follow status: %v", err)
			json.NewEncoder(w).Encode(map[string]interface{}{
				"success": false,
				"error":   "Failed to check follow status",
			})
			return
		}
		
		if status.Valid {
			followStatus = status.String
		}
	}

	query := `
        WITH post_images_latest AS (
            SELECT post_id, image_path
            FROM post_images
            WHERE (post_id, created_at) IN (
                SELECT post_id, MAX(created_at)
                FROM post_images
                GROUP BY post_id
            )
        )
        SELECT 
            p.post_id, 
            p.user_id, 
            p.post_content, 
            p.post_created_at, 
            p.privacy_level,
            u.nickname,
            u.avatar,
            COALESCE(pl.like_count, 0) as like_count,
            COALESCE(pd.dislike_count, 0) as dislike_count,
            CASE WHEN ul.user_id IS NOT NULL THEN true ELSE false END as user_liked,
            CASE WHEN ud.user_id IS NOT NULL THEN true ELSE false END as user_disliked,
            pi.image_path
        FROM posts p
        JOIN users u ON p.user_id = u.user_id
        LEFT JOIN post_images_latest pi ON p.post_id = pi.post_id
        LEFT JOIN (
            SELECT post_id, COUNT(*) as like_count
            FROM post_likes
            WHERE post_is_like = true
            GROUP BY post_id
        ) pl ON p.post_id = pl.post_id
        LEFT JOIN (
            SELECT post_id, COUNT(*) as dislike_count
            FROM post_likes
            WHERE post_is_like = false
            GROUP BY post_id
        ) pd ON p.post_id = pd.post_id
        LEFT JOIN post_likes ul ON p.post_id = ul.post_id 
            AND ul.user_id = ? 
            AND ul.post_is_like = true
        LEFT JOIN post_likes ud ON p.post_id = ud.post_id 
            AND ud.user_id = ? 
            AND ud.post_is_like = false
        WHERE p.user_id = ?
        AND (
            ? = true  -- isOwnProfile
            OR (? = 'accepted' AND (
                p.privacy_level = 'public' 
                OR p.privacy_level = 'private'
                OR p.privacy_level = 'almost-private'
            ))  -- followStatus for followers
            OR (? != 'accepted' AND (
                p.privacy_level = 'public'
                OR (p.privacy_level = 'almost-private' AND EXISTS (
                    SELECT 1 FROM followers 
                    WHERE follower_id = ? AND followed_id = ? AND status = 'accepted'
                ))
            ))  -- non-followers can see public posts and almost-private posts if they follow
        )
        ORDER BY p.post_created_at DESC`

	rows, err := db.Query(query, session.UserID, session.UserID, userID, isOwnProfile, followStatus, followStatus, session.UserID, userID)
	if err != nil {
		log.Printf("Error querying posts: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to fetch posts",
		})
		return
	}
	defer rows.Close()

	var posts []map[string]interface{}
	for rows.Next() {
		var post struct {
			PostID       int
			UserID       int
			Content      string
			CreatedAt    string
			Privacy      string
			Nickname     string
			Avatar       string
			Likes        int
			Dislikes     int
			UserLiked    bool
			UserDisliked bool
			ImagePath    sql.NullString
		}

		err := rows.Scan(
			&post.PostID,
			&post.UserID,
			&post.Content,
			&post.CreatedAt,
			&post.Privacy,
			&post.Nickname,
			&post.Avatar,
			&post.Likes,
			&post.Dislikes,
			&post.UserLiked,
			&post.UserDisliked,
			&post.ImagePath,
		)
		if err != nil {
			log.Printf("Error scanning post: %v", err)
			continue
		}

		postMap := map[string]interface{}{
			"post_id":         post.PostID,
			"user_id":         post.UserID,
			"post_content":    post.Content,
			"post_created_at": post.CreatedAt,
			"privacy_level":   post.Privacy,
			"nickname":        post.Nickname,
			"avatar":          post.Avatar,
			"like_count":      post.Likes,
			"dislike_count":   post.Dislikes,
			"user_liked":      post.UserLiked,
			"user_disliked":   post.UserDisliked,
		}
		if post.ImagePath.Valid {
			postMap["image_path"] = post.ImagePath.String
		}
		posts = append(posts, postMap)
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"posts":   posts,
	})
}

// GetLikedPosts handles fetching posts that a user has liked
func GetLikedPosts(w http.ResponseWriter, r *http.Request, db *sql.DB) {
	w.Header().Set("Content-Type", "application/json")

	if r.Method != http.MethodGet {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Method not allowed",
		})
		return
	}

	// Get user ID from URL path
	userID := r.URL.Query().Get("userId")
	if userID == "" {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "User ID is required",
		})
		return
	}

	// Get session to check if the requester is authorized
	session, err := GetSession(r, db)
	if err != nil {
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Unauthorized",
		})
		return
	}

	query := `
		WITH post_images_latest AS (
			SELECT post_id, image_path
			FROM post_images
			WHERE (post_id, created_at) IN (
				SELECT post_id, MAX(created_at)
				FROM post_images
				GROUP BY post_id
			)
		)
		SELECT 
			p.post_id, 
			p.user_id, 
			p.post_content, 
			p.post_created_at, 
			p.privacy_level,
			u.nickname,
			u.avatar,
			COALESCE(pl.like_count, 0) as like_count,
			COALESCE(pd.dislike_count, 0) as dislike_count,
			CASE WHEN ul.user_id IS NOT NULL THEN true ELSE false END as user_liked,
			CASE WHEN ud.user_id IS NOT NULL THEN true ELSE false END as user_disliked,
			pi.image_path
		FROM posts p
		JOIN users u ON p.user_id = u.user_id
		JOIN post_likes lp ON p.post_id = lp.post_id AND lp.user_id = ? AND lp.post_is_like = true
		LEFT JOIN post_images_latest pi ON p.post_id = pi.post_id
		LEFT JOIN (
			SELECT post_id, COUNT(*) as like_count
			FROM post_likes
			WHERE post_is_like = true
			GROUP BY post_id
		) pl ON p.post_id = pl.post_id
		LEFT JOIN (
			SELECT post_id, COUNT(*) as dislike_count
			FROM post_likes
			WHERE post_is_like = false
			GROUP BY post_id
		) pd ON p.post_id = pd.post_id
		LEFT JOIN post_likes ul ON p.post_id = ul.post_id 
			AND ul.user_id = ? 
			AND ul.post_is_like = true
		LEFT JOIN post_likes ud ON p.post_id = ud.post_id 
			AND ud.user_id = ? 
			AND ud.post_is_like = false
		ORDER BY p.post_created_at DESC`

	rows, err := db.Query(query, userID, session.UserID, session.UserID)
	if err != nil {
		log.Printf("Error querying liked posts: %v", err)
		json.NewEncoder(w).Encode(map[string]interface{}{
			"success": false,
			"error":   "Failed to fetch liked posts",
		})
		return
	}
	defer rows.Close()

	var posts []map[string]interface{}
	for rows.Next() {
		var post struct {
			PostID       int
			UserID       int
			Content      string
			CreatedAt    string
			Privacy      string
			Nickname     string
			Avatar       string
			Likes        int
			Dislikes     int
			UserLiked    bool
			UserDisliked bool
			ImagePath    sql.NullString
		}

		err := rows.Scan(
			&post.PostID,
			&post.UserID,
			&post.Content,
			&post.CreatedAt,
			&post.Privacy,
			&post.Nickname,
			&post.Avatar,
			&post.Likes,
			&post.Dislikes,
			&post.UserLiked,
			&post.UserDisliked,
			&post.ImagePath,
		)
		if err != nil {
			log.Printf("Error scanning liked post: %v", err)
			continue
		}

		postMap := map[string]interface{}{
			"post_id":         post.PostID,
			"user_id":         post.UserID,
			"post_content":    post.Content,
			"post_created_at": post.CreatedAt,
			"privacy_level":   post.Privacy,
			"nickname":        post.Nickname,
			"avatar":          post.Avatar,
			"likes":           post.Likes,
			"dislikes":        post.Dislikes,
			"user_liked":      post.UserLiked,
			"user_disliked":   post.UserDisliked,
		}
		if post.ImagePath.Valid {
			postMap["image_path"] = post.ImagePath.String
		}
		posts = append(posts, postMap)
	}

	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"posts":   posts,
	})
}
