package forum

import (
	"time"
	"github.com/gorilla/websocket"
	"sync"

)

type User struct {
	UserID    int
	NickName  string
	Age       int
	Gender    string
	FirstName string
	LastName  string
	Email     string
	Password  string
	Status    string 
    LastMessageTimestamp string `json:"lastMessageTimestamp"`
}

type Post struct {
	PostID       int
	UserID       int
	PostContent  string
	CreatedAt    time.Time
	LikeCount    int
	DislikeCount int
}

type PostLike struct {
	PostLikeID int
	UserID     int
	PostID     int
	IsLike     bool
}

type PostDislike struct {
	PostDislikeID int
	UserID        int
	PostID        int
	IsDislike     bool
}

type Comment struct {
	CommentID      int
	PostID         int
	UserID         int
	CommentContent string
	CreatedAt      time.Time
	Username       string
	LikeCount      int
	DislikeCount   int
}

type CommentLike struct {
	CommentLikeID int
	UserID        int
	CommentID     int
	IsLike        bool
}

type CommentDislike struct {
	CommentDislikeID int
	UserID           int
	CommentID        int
	IsDislike        bool
}

type Category struct {
	CatID   int
	CatName string
	PostID  int
}

type Session struct {
	SessionID string
	UserID    int
	ExpiresAt time.Time
}

type Error struct {
	Err    int
	ErrStr string
}

type PostCategory struct {
	PostID     int
	CategoryID int
}


type Message struct {
    ID         int       `json:"id"`
    Type       string    `json:"type"`
    SenderID   int       `json:"senderId"`
    ReceiverID int       `json:"receiverId"`
    Content    interface{}    `json:"content"`
    CreatedAt  time.Time `json:"createdAt"`
	SenderName string    `json:"senderName"`
    Timestamp  string    `json:"timestamp"`
}



type Notification struct {
    ID        int       `json:"id"`
    UserID    int       `json:"userId"`
    SenderID  int       `json:"senderId"`
    Message   string    `json:"message"`
	Sender    string    `json:"sender"`  // Add this line
    CreatedAt time.Time `json:"createdAt"`
    Read      bool      `json:"read"`
}


type Client struct {
    Conn     *websocket.Conn
    UserID   int
    ChatID   int
    mu       sync.Mutex
}

type Conversation struct {
    UserID1   int
    UserID2   int
    Messages  []Message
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

