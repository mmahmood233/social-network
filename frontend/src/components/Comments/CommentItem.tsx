import React from 'react';
import { Comment } from '../../types';

interface CommentItemProps {
    comment: Comment;
}

const CommentItem: React.FC<CommentItemProps> = ({ comment }) => (
    <div className="comment">
        <strong>{comment.username}</strong>: {comment.commentContent} {/* Use commentContent here */}
        <p>Likes: {comment.likeCount} | Dislikes: {comment.dislikeCount}</p>
        <p>Posted on: {new Date(comment.createdAt).toLocaleString()}</p>
    </div>
);

export default CommentItem;