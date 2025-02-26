'use client'

import { Card, CardBody, Button, Input } from "@nextui-org/react";
import { useState, useEffect } from "react";
import axios from "axios";
import { HeartIcon, ChatBubbleLeftIcon, HandThumbDownIcon } from "@heroicons/react/24/outline";

interface Comment {
    id: number;
    userId: number;
    content: string;
    createdAt: string;
    nickname: string;
    avatar?: string;
    likes: number;
    dislikes: number;
    userReaction: string | null;
}

interface Post {
    id: number;
    userId: number;
    content: string;
    createdAt: string;
    nickname: string;
    avatar?: string;
    likes: number;
    dislikes: number;
    userReaction: string | null;
    comments?: Comment[];
    groupId: number;
}

interface GroupPostsProps {
    posts: Post[];
    currentUserId: number | null;
    onPostsChange: () => void;
}

interface ReactionButtonsProps {
    likes: number;
    dislikes: number;
    userReaction: string | null;
    onReact: (type: 'like' | 'dislike') => Promise<void>;
    className?: string;
}

const ReactionButtons = ({ likes, dislikes, userReaction, onReact, className = '' }: ReactionButtonsProps) => {
    const handleReaction = async (type: 'like' | 'dislike') => {
        try {
            await onReact(type);
        } catch (error) {
            console.error('Error handling reaction:', error);
        }
    };

    return (
        <div className={`flex items-center gap-4 ${className}`}>
            <Button
                size="sm"
                variant={userReaction === 'like' ? 'solid' : 'light'}
                color={userReaction === 'like' ? 'primary' : 'default'}
                onClick={() => handleReaction('like')}
                className="flex items-center gap-1"
                isDisabled={false}
                startContent={<HeartIcon className="w-5 h-5" />}
            >
                {likes}
            </Button>
            <Button
                size="sm"
                variant={userReaction === 'dislike' ? 'solid' : 'light'}
                color={userReaction === 'dislike' ? 'danger' : 'default'}
                onClick={() => handleReaction('dislike')}
                className="flex items-center gap-1"
                isDisabled={false}
                startContent={<HandThumbDownIcon className="w-5 h-5" />}
            >
                {dislikes}
            </Button>
        </div>
    );
};

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';

export default function GroupPosts({ posts, currentUserId, onPostsChange }: GroupPostsProps) {
    const [comments, setComments] = useState<{ [key: number]: Comment[] }>({});
    const [newComment, setNewComment] = useState<{ [key: number]: string }>({});
    const [showComments, setShowComments] = useState<{ [key: number]: boolean }>({});

    // Helper function to format dates consistently
    const formatDate = (dateString: string) => {
        try {
            // First try parsing as ISO string
            let date = new Date(dateString);
            
            // If invalid, try parsing as Unix timestamp
            if (isNaN(date.getTime())) {
                date = new Date(parseInt(dateString) * 1000);
            }
            
            // If still invalid, return a default string
            if (isNaN(date.getTime())) {
                return 'Just now';
            }

            return date.toLocaleString('en-US', {
                month: 'numeric',
                day: 'numeric',
                year: 'numeric',
                hour: 'numeric',
                minute: 'numeric',
                hour12: true
            });
        } catch (error) {
            return 'Just now';
        }
    };

    const fetchComments = async (postId: number) => {
        try {
            const response = await axios.get(`${BASE_URL}/api/groups/comments/${postId}`, {
                withCredentials: true
            });
            
            if (response.data.success) {
                setComments(prev => ({
                    ...prev,
                    [postId]: response.data.comments || []
                }));
            }
        } catch (error) {
            console.error('Error fetching comments:', error);
            setComments(prev => ({
                ...prev,
                [postId]: []
            }));
        }
    };

    const handleCreateComment = async (postId: number) => {
        if (!newComment[postId]?.trim()) return;

        try {
            const response = await axios.post(`${BASE_URL}/api/groups/comments/create`, {
                postId: postId,
                content: newComment[postId].trim(),
                groupId: posts.find(post => post.id === postId)?.groupId
            }, {
                withCredentials: true
            });

            if (response.data.success) {
                setNewComment(prev => ({ ...prev, [postId]: '' }));
                await fetchComments(postId);
            }
        } catch (error) {
            console.error('Error creating comment:', error);
        }
    };

    const handlePostReaction = async (postId: number, type: 'like' | 'dislike') => {
        try {
            const response = await axios.post(`${BASE_URL}/api/groups/posts/react`, {
                postId,
                type
            }, {
                withCredentials: true,
                headers: {
                    'Content-Type': 'application/json'
                }
            });

            if (response.data.success) {
                onPostsChange();
            }
        } catch (error) {
            console.error('Error handling post reaction:', error);
        }
    };

    const handleCommentReaction = async (commentId: number, type: 'like' | 'dislike') => {
        try {
            const response = await axios.post(`${BASE_URL}/api/groups/comments/react`, {
                commentId,
                type
            }, {
                withCredentials: true,
                headers: {
                    'Content-Type': 'application/json'
                }
            });

            if (response.data.success) {
                // Refresh the comments for the specific post
                const postId = Object.keys(comments).find(postId => 
                    comments[parseInt(postId)].some(comment => comment.id === commentId)
                );
                if (postId) {
                    await fetchComments(parseInt(postId));
                }
            }
        } catch (error) {
            console.error('Error handling comment reaction:', error);
        }
    };

    useEffect(() => {
        Object.entries(showComments).forEach(([postId, isShown]) => {
            if (isShown) {
                fetchComments(Number(postId));
            }
        });
    }, [showComments]);

    if (!posts || posts.length === 0) {
        return (
            <Card className="mt-4">
                <CardBody>No posts yet</CardBody>
            </Card>
        );
    }

    return (
        <div className="space-y-4">
            {posts.map((post) => (
                <div key={`post-${post.id}`} className="bg-white rounded-lg p-4 shadow">
                    {/* Post header */}
                    <div className="flex items-center gap-2 mb-2">
                        <div className="w-8 h-8 bg-gray-200 rounded-full flex items-center justify-center">
                            {post.avatar ? (
                                <img src={post.avatar} alt={post.nickname} className="w-8 h-8 rounded-full" />
                            ) : (
                                <span className="text-gray-600 font-medium">
                                    {(post.nickname || 'A').charAt(0).toUpperCase()}
                                </span>
                            )}
                        </div>
                        <div>
                            <div className="font-semibold">{post.nickname || 'Anonymous'}</div>
                            <div className="text-sm text-gray-500">
                                {formatDate(post.createdAt)}
                            </div>
                        </div>
                    </div>

                    {/* Post content */}
                    <div className="my-3">{post.content}</div>

                    {/* Action buttons */}
                    <div className="flex items-center gap-4 mt-4">
                        <ReactionButtons
                            likes={post.likes}
                            dislikes={post.dislikes}
                            userReaction={post.userReaction}
                            onReact={(type) => handlePostReaction(post.id, type)}
                        />
                        <Button
                            size="sm"
                            variant="light"
                            onClick={() => {
                                setShowComments(prev => ({
                                    ...prev,
                                    [post.id]: !prev[post.id]
                                }));
                            }}
                            className="flex items-center gap-1"
                        >
                            <ChatBubbleLeftIcon className="w-5 h-5" />
                            <span>{(comments[post.id] || []).length}</span>
                        </Button>
                    </div>

                    {/* Comments section */}
                    {showComments[post.id] && (
                        <div className="mt-4">
                            {/* Comment input */}
                            <div className="flex gap-2 mb-4">
                                <Input
                                    value={newComment[post.id] || ''}
                                    onChange={(e) => setNewComment(prev => ({ ...prev, [post.id]: e.target.value }))}
                                    placeholder="Write a comment..."
                                    onKeyPress={(e) => {
                                        if (e.key === 'Enter') {
                                            handleCreateComment(post.id);
                                        }
                                    }}
                                />
                                <Button
                                    color="primary"
                                    onClick={() => handleCreateComment(post.id)}
                                >
                                    Post
                                </Button>
                            </div>

                            {/* Comments list */}
                            <div className="space-y-3">
                                {(comments[post.id] || []).map((comment: Comment) => (
                                    <div key={comment.id} className="flex items-start gap-2">
                                        <div className="w-8 h-8 rounded-full bg-gray-300 flex items-center justify-center text-sm font-medium text-gray-600">
                                            {comment.avatar ? (
                                                <img src={comment.avatar} alt={comment.nickname} className="w-8 h-8 rounded-full" />
                                            ) : (
                                                <span>
                                                    {(comment.nickname || 'A').charAt(0).toUpperCase()}
                                                </span>
                                            )}
                                        </div>
                                        <div className="flex-1">
                                            <div className="bg-gray-100 rounded-2xl p-3">
                                                <p className="font-semibold text-sm">{comment.nickname || 'Anonymous'}</p>
                                                <p className="text-sm">{comment.content}</p>
                                            </div>
                                            <div className="flex items-center gap-4 mt-2">
                                                <ReactionButtons
                                                    likes={comment.likes}
                                                    dislikes={comment.dislikes}
                                                    userReaction={comment.userReaction}
                                                    onReact={(type) => handleCommentReaction(comment.id, type)}
                                                    className="scale-90"
                                                />
                                                <span className="text-xs text-gray-500">
                                                    {formatDate(comment.createdAt)}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                                {(comments[post.id] || []).length === 0 && (
                                    <div className="text-center text-gray-500">
                                        No comments yet
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            ))}
        </div>
    );
}
