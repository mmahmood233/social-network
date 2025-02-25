'use client'

import { Card, CardBody, Button, Input } from "@nextui-org/react";
import { useState, useEffect } from "react";
import axios from "axios";
import { HeartIcon, ChatBubbleLeftIcon, HandThumbDownIcon } from "@heroicons/react/24/outline";

interface Comment {
    commentId: number;
    userId: number;
    content: string;
    created_at: string;
    username: string;
}

interface Post {
    postId: number;
    userId: number;
    content: string;
    created_at: string;
    username: string;
    comments?: Comment[];
}

interface GroupPostsProps {
    posts: Post[];
    groupId: number;
    fetchPosts: () => void;
}

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';

export default function GroupPosts({ posts, groupId, fetchPosts }: GroupPostsProps) {
    const [comments, setComments] = useState<{ [key: number]: any[] }>({});
    const [newComment, setNewComment] = useState<{ [key: number]: string }>({});
    const [showComments, setShowComments] = useState<{ [key: number]: boolean }>({});

    // Helper function to format dates consistently
    const formatDate = (dateString: string) => {
        try {
            return new Date(dateString).toLocaleString('en-US', {
                month: 'numeric',
                day: 'numeric',
                year: 'numeric',
                hour: 'numeric',
                minute: 'numeric',
                hour12: true
            });
        } catch (error) {
            return 'Unknown date';
        }
    };

    const fetchComments = async (postId: number) => {
        try {
            console.log('Fetching comments for post:', postId);
            const response = await axios.get(`${BASE_URL}/api/groups/comments/${postId}?groupId=${groupId}`, {
                withCredentials: true
            });
            console.log('Raw comments response:', response.data);
            
            setComments(prev => ({
                ...prev,
                [postId]: response.data || []
            }));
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
            await axios.post(`${BASE_URL}/api/groups/comments/create`, {
                postId: postId,
                content: newComment[postId].trim(),
                groupId: groupId
            }, {
                withCredentials: true
            });

            setNewComment(prev => ({ ...prev, [postId]: '' }));
            await fetchComments(postId);
        } catch (error) {
            console.error('Error creating comment:', error);
        }
    };

    useEffect(() => {
        Object.entries(showComments).forEach(([postId, isShown]) => {
            if (isShown) {
                fetchComments(Number(postId));
            }
        });
    }, [showComments]);

    useEffect(() => {
        console.log('Comments state updated:', comments);
    }, [comments]);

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
                <div key={`post-${post.postId}`} className="bg-white rounded-lg p-4 shadow">
                    {/* Post header */}
                    <div className="flex items-center gap-2 mb-2">
                        <div className="w-8 h-8 bg-gray-200 rounded-full flex items-center justify-center">
                            {post.username ? post.username.charAt(0).toUpperCase() : 'U'}
                        </div>
                        <div>
                            <div className="font-semibold">{post.username || 'Unknown User'}</div>
                            <div className="text-sm text-gray-500">
                                {formatDate(post.created_at)}
                            </div>
                        </div>
                    </div>

                    {/* Post content */}
                    <div className="my-3">{post.content}</div>

                    {/* Action buttons */}
                    <div className="flex items-center gap-4 mt-4 text-gray-500">
                        <button className="flex items-center gap-1">
                            <HeartIcon className="w-5 h-5" />
                            <span>0</span>
                        </button>
                        <button 
                            className="flex items-center gap-1"
                            onClick={() => {
                                setShowComments(prev => ({
                                    ...prev,
                                    [post.postId]: !prev[post.postId]
                                }));
                            }}
                        >
                            <ChatBubbleLeftIcon className="w-5 h-5" />
                            <span>{(comments[post.postId] || []).length}</span>
                        </button>
                        <button className="flex items-center gap-1">
                            <HandThumbDownIcon className="w-5 h-5" />
                            <span>0</span>
                        </button>
                    </div>

                    {/* Comments section */}
                    {showComments[post.postId] && (
                        <div className="mt-4">
                            {/* Comment input */}
                            <div className="flex gap-2 mb-4">
                                <input
                                    type="text"
                                    value={newComment[post.postId] || ''}
                                    onChange={(e) => setNewComment(prev => ({ ...prev, [post.postId]: e.target.value }))}
                                    placeholder="Write a comment..."
                                    className="flex-1 p-2 rounded-lg border border-gray-300 focus:outline-none focus:border-blue-500"
                                    onKeyPress={(e) => {
                                        if (e.key === 'Enter') {
                                            handleCreateComment(post.postId);
                                        }
                                    }}
                                />
                                <button
                                    onClick={() => handleCreateComment(post.postId)}
                                    className="px-4 py-2 text-white rounded-lg bg-gradient-to-r from-blue-500 to-purple-500 hover:from-blue-600 hover:to-purple-600"
                                >
                                    Post
                                </button>
                            </div>

                            {/* Comments list */}
                            <div className="space-y-3">
                                {(comments[post.postId] || []).map((comment: any, index: number) => (
                                    <div key={`${comment.commentId}-${index}`} className="flex items-start gap-2">
                                        <div className="w-8 h-8 rounded-full bg-gray-300 flex items-center justify-center text-sm font-medium text-gray-600">
                                            {comment.username?.[0]?.toUpperCase() || 'U'}
                                        </div>
                                        <div className="flex-1">
                                            <div className="bg-gray-100 rounded-2xl p-3">
                                                <p className="font-semibold text-sm">{comment.username || 'User'}</p>
                                                <p className="text-sm">{comment.content}</p>
                                            </div>
                                            <div className="flex gap-4 mt-1 text-xs text-gray-500">
                                                <span>{formatDate(comment.created_at)}</span>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                                {(comments[post.postId] || []).length === 0 && (
                                    <p className="text-center text-gray-500 text-sm">No comments yet. Be the first to comment!</p>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            ))}
        </div>
    );
}
