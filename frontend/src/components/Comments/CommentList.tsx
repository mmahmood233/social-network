import React from 'react';
import CommentItem from './CommentItem';
import { Comment } from '../../types';

interface CommentListProps {
    comments: Comment[];
}

const CommentList: React.FC<CommentListProps> = ({ comments }) => {
    console.log("Rendering comments:", comments); // Debugging log
    return (
        <div className="comments">
            {comments.map(comment => (
                <CommentItem key={comment.commentId} comment={comment} />
            ))}
        </div>
    );
};

export default CommentList;