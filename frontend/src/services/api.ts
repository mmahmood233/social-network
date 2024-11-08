import axios from 'axios';

const api = axios.create({
    baseURL: 'http://localhost:8800/api',
    withCredentials: true, // Ensure cookies are sent if needed
});

export default api;

export const getPosts = async () => {
    return await api.get('/posts', { withCredentials: true });
};