// types.ts
export interface Comment {
    commentId: number;
    postId: number;
    userId: number;
    username: string; // Now we have username from the backend
    commentContent: string; // Changed from 'content' to 'commentContent'
    createdAt: string;
    likeCount: number;
    dislikeCount: number;
}

export interface Post {
    postId: number;
    userId: number;
    content: string;
    createdAt: string;
    username: string;
    categories: string[];
    likeCount: number;
    dislikeCount: number;
    comments?: Comment[]; // Optional comments array
}

export interface User {
    userId: number;
    nickName: string;
    age?: number;
    gender?: string;
    firstName?: string;
    status: string; // online or offline status
    lastMessageTimestamp?: string;
}