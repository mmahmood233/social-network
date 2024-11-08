import api from '../api';
import loadComments from './loadComments';
import { Post } from '../../types';

const addComment = async (
    postId: number,
    content: string,
    posts: Post[],
    setPosts: React.Dispatch<React.SetStateAction<Post[]>>
) => {
    try {
        const response = await api.post(
            '/comments/create',
            { commentCont: content, postID: postId },
            { withCredentials: true }
        );

        if (response.data.success) {
            await loadComments(postId, posts, setPosts); // Reload comments to show the new one
        } else {
            console.error('Failed to add comment');
        }
    } catch (err) {
        console.error('Error adding comment:', err);
    }
};

export default addComment;