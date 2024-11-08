// src/components/Comments/CommentList.tsx

import React from 'react';
import { Comment } from '../../types';
import CommentItem from './CommentItem';

interface CommentListProps {
    comments: Comment[];
    onLike: (commentId: number) => void;
    onDislike: (commentId: number) => void;
}

const CommentList: React.FC<CommentListProps> = ({ comments, onLike, onDislike }) => {
    return (
        <div>
            {comments.map(comment => (
                <CommentItem
                    key={comment.commentId}
                    comment={comment}
                    onLike={() => onLike(comment.commentId)}
                    onDislike={() => onDislike(comment.commentId)}
                />
            ))}
        </div>
    );
};

export default CommentList;