import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';

const CreatePost: React.FC = () => {
    const [content, setContent] = useState('');
    const [categories, setCategories] = useState<string[]>([]);
    const [error, setError] = useState('');
    const navigate = useNavigate();

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const response = await api.post('/posts/create', {
                postCont: content,
                catCont: categories.length ? categories : ['General'], // Default to 'General' if empty
            }, { withCredentials: true });

            if (response.data.success) {
                navigate('/home'); // Redirect to home after successful post creation
            } else {
                setError(response.data.error || 'Failed to create post.');
            }
        } catch (err) {
            setError('An error occurred. Please try again.');
        }
    };

    const handleCategoryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value;
        setCategories(value.split(',').map(cat => cat.trim()));
    };

    return (
        <div>
            <h2>Create a New Post</h2>
            <form onSubmit={handleSubmit}>
                <textarea
                    placeholder="Post content"
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    required
                />
                <input
                    type="text"
                    placeholder="Categories (comma-separated)"
                    onChange={handleCategoryChange}
                />
                <button type="submit">Post</button>
            </form>
            {error && <p style={{ color: 'red' }}>{error}</p>}
        </div>
    );
};

export default CreatePost;