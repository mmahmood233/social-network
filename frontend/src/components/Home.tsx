import React from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';

const Home: React.FC = () => {
    const navigate = useNavigate();

    const handleCreatePost = () => {
        navigate('/create-post');
    };

    const handleLogout = async () => {
        try {
            const response = await api.post('/logout', {}, { withCredentials: true });
            if (response.data.success) {
                navigate('/login'); // Redirect to login page after logout
            } else {
                console.error('Logout failed');
            }
        } catch (err) {
            console.error('Error logging out', err);
        }
    };

    return (
        <div>
            <h1>Welcome to the Home Page</h1>
            <button onClick={handleCreatePost}>Create Post</button>
            <button onClick={handleLogout} style={{ marginLeft: '10px' }}>Logout</button>
        </div>
    );
};

export default Home;