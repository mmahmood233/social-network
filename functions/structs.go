package forum

import (
	"time"
	"github.com/gorilla/websocket"
	"sync"
)

type User struct {
	UserID              int       `json:"userId"`
	NickName            string    `json:"nickName"`
	DateOfBirth         string       `json:"date_of_birth"`
	Gender              string    `json:"gender"`
	FirstName           string    `json:"firstName"`
	LastName            string    `json:"lastName"`
	Email               string    `json:"email"`
	Password            string    `json:"password"`
	Avatar              string    `json:"avatar"`           
	AboutMe             string    `json:"aboutMe"`        
	Status              string    `json:"status"`
	LastMessageTimestamp string    `json:"lastMessageTimestamp"`
	ProfileVisibility    string    `json:"profileVisibility"` // public or private
}

type Post struct {
	PostID       int       `json:"postId"`
	UserID       int       `json:"userId"`
	PostContent  string    `json:"postContent"`
	CreatedAt    time.Time `json:"createdAt"`
	LikeCount    int       `json:"likeCount"`
	DislikeCount int       `json:"dislikeCount"`
	PrivacyLevel string    `json:"privacyLevel"`
}

type PostLike struct {
	PostLikeID int  `json:"postLikeId"`
	UserID     int  `json:"userId"`
	PostID     int  `json:"postId"`
	IsLike     bool `json:"isLike"`
}

type PostDislike struct {
	PostDislikeID int  `json:"postDislikeId"`
	UserID        int  `json:"userId"`
	PostID        int  `json:"postId"`
	IsDislike     bool `json:"isDislike"`
}

type Comment struct {
	CommentID      int       `json:"commentId"`
	PostID         int       `json:"postId"`
	UserID         int       `json:"userId"`
	CommentContent string    `json:"commentContent"`
	CreatedAt      time.Time `json:"createdAt"`
	Username       string    `json:"username"`
	LikeCount      int       `json:"likeCount"`
	DislikeCount   int       `json:"dislikeCount"`
}

type CommentLike struct {
	CommentLikeID int  `json:"commentLikeId"`
	UserID        int  `json:"userId"`
	CommentID     int  `json:"commentId"`
	IsLike        bool `json:"isLike"`
}

type CommentDislike struct {
	CommentDislikeID int  `json:"commentDislikeId"`
	UserID           int  `json:"userId"`
	CommentID        int  `json:"commentId"`
	IsDislike        bool `json:"isDislike"`
}

type Category struct {
	CatID   int    `json:"catId"`
	CatName string `json:"catName"`
	PostID  int    `json:"postId"`
}

type Session struct {
	SessionID string    `json:"sessionId"`
	UserID    int       `json:"userId"`
	ExpiresAt time.Time `json:"expiresAt"`
}

type Error struct {
	Err    int    `json:"err"`
	ErrStr string `json:"errStr"`
}

type PostCategory struct {
	PostID     int `json:"postId"`
	CategoryID int `json:"categoryId"`
}

type Message struct {
	ID         int         `json:"id"`
	Type       string      `json:"type"`
	SenderID   int         `json:"senderId"`
	ReceiverID int         `json:"receiverId"`
	Content    interface{} `json:"content"`
	CreatedAt  string      `json:"createdAt"`
	SenderName string      `json:"senderName"`
	Timestamp  string      `json:"timestamp"`
}

type Notification struct {
	ID        int       `json:"id"`
	UserID    int       `json:"userId"`
	SenderID  int       `json:"senderId"`
	Type      string    `json:"type"`    // "follow_request" or "follow_accept"
	Message   string    `json:"message"`
	Sender    string    `json:"sender"`
	CreatedAt time.Time `json:"createdAt"`
	Read      bool      `json:"read"`
}

type Client struct {
	Conn   *websocket.Conn `json:"conn"`
	UserID int            `json:"userId"`
	ChatID int            `json:"chatId"`
	mu     sync.Mutex     `json:"-"` // Using - to exclude from JSON
}

type Conversation struct {
	UserID1  int       `json:"userId1"`
	UserID2  int       `json:"userId2"`
	Messages []Message `json:"messages"`
}

type WebSocketMessage struct {
	Type    string      `json:"type"`
	Content interface{} `json:"content"`
}

type RecentChat struct {
	UserID      int    `json:"userId"`
	UserName    string `json:"userName"`
	LastMessage string `json:"lastMessage"`
	UnreadCount int    `json:"unreadCount"`
}

type Group struct {
    GroupID     int       `json:"groupId"`
    Title       string    `json:"title"`
    Description string    `json:"description"`
    CreatorID   int       `json:"creatorId"`
    CreatedAt   time.Time `json:"createdAt"`
}