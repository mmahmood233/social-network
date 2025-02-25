'use client'

import { Card, CardBody } from "@nextui-org/react";
import { useState, useEffect } from "react";
import axios from "axios";

interface Comment {
    comment_id: number;
    content: string;
    created_at: string;
    username: string;
}

interface Post {
    post_id: number;
    user_id: number;
    content: string;
    createdAt: string;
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
                <div key={post.post_id} className="bg-white rounded-lg p-4 shadow">
                    {/* Post header */}
                    <div className="flex items-center gap-2 mb-2">
                        <div className="w-8 h-8 bg-gray-200 rounded-full flex items-center justify-center">
                            {post.username ? post.username.charAt(0).toUpperCase() : 'U'}
                        </div>
                        <div>
                            <div className="font-semibold">{post.username || 'Unknown User'}</div>
                            <div className="text-sm text-gray-500">
                                {post.createdAt ? new Date(post.createdAt).toLocaleDateString('en-US', {
                                    month: '2-digit',
                                    day: '2-digit',
                                    year: 'numeric'
                                }) + ', ' + new Date(post.createdAt).toLocaleTimeString('en-US', {
                                    hour: '2-digit',
                                    minute: '2-digit',
                                    hour12: true
                                }) : 'Just now'}
                            </div>
                        </div>
                    </div>

                    {/* Post content */}
                    <div className="my-3">Content: {post.content}</div>
                </div>
            ))}
        </div>
    );
}
