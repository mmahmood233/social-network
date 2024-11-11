import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import UserList from '../UserList';

const CreatePost: React.FC = () => {
    const [postData, setPostData] = useState({
        postCont: '',
        catCont: [''],
        privacyLevel: 'public'
    });
    const [error, setError] = useState('');
    const navigate = useNavigate();

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const response = await api.post('/posts/create', postData, { withCredentials: true });
            if (response.data.success) {
                navigate('/home');
            } else {
                setError(response.data.error || 'Failed to create post');
            }
        } catch (err) {
            setError('An error occurred while creating the post');
        }
    };

    const addCategory = () => {
        setPostData(prev => ({
            ...prev,
            catCont: [...prev.catCont, '']
        }));
    };

    const removeCategory = (index: number) => {
        setPostData(prev => ({
            ...prev,
            catCont: prev.catCont.filter((_, i) => i !== index)
        }));
    };

    const updateCategory = (index: number, value: string) => {
        setPostData(prev => ({
            ...prev,
            catCont: prev.catCont.map((cat, i) => i === index ? value : cat)
        }));
    };

    return (
        <div className="home-container">
            <aside className="sidebar-left">
                <UserList />
            </aside>

            <main className="main-content">
                <div className="create-post-card">
                    <h2>Create New Post</h2>
                    <form onSubmit={handleSubmit} className="create-post-form">
                        <div className="form-group">
                            <textarea
                                placeholder="What's on your mind?"
                                value={postData.postCont}
                                onChange={(e) => setPostData(prev => ({ ...prev, postCont: e.target.value }))}
                                required
                            />
                        </div>

                        <div className="categories-section">
                            <label>Categories:</label>
                            {postData.catCont.map((category, index) => (
                                <div key={index} className="category-input-group">
                                    <input
                                        type="text"
                                        value={category}
                                        onChange={(e) => updateCategory(index, e.target.value)}
                                        placeholder="Enter category"
                                    />
                                    {postData.catCont.length > 1 && (
                                        <button
                                            type="button"
                                            className="remove-category"
                                            onClick={() => removeCategory(index)}
                                        >
                                            ×
                                        </button>
                                    )}
                                </div>
                            ))}
                            <button
                                type="button"
                                className="add-category"
                                onClick={addCategory}
                            >
                                + Add Category
                            </button>
                        </div>

                        <div className="privacy-section">
                            <label>Privacy Level:</label>
                            <select
                                value={postData.privacyLevel}
                                onChange={(e) => setPostData(prev => ({ ...prev, privacyLevel: e.target.value }))}
                            >
                                <option value="public">Public</option>
                                <option value="private">Private</option>
                                <option value="almost_private">Almost Private</option>
                            </select>
                        </div>

                        {error && <div className="error-message">{error}</div>}

                        <div className="form-actions">
                            <button type="button" className="secondary-button" onClick={() => navigate('/home')}>
                                Cancel
                            </button>
                            <button type="submit" className="primary-button">
                                Create Post
                            </button>
                        </div>
                    </form>
                </div>
            </main>

            <aside className="sidebar-right">
                <div className="notifications-panel">
                    <h3>Notifications</h3>
                </div>
            </aside>
        </div>
    );
};

export default CreatePost;
