import api from './api';
import { User } from '../types';

export const fetchUserList = async (): Promise<User[]> => {
    try {
        const response = await api.get('/userlist', { withCredentials: true });
        if (response.data.success) {
            return response.data.users;
        } else {
            throw new Error('Failed to fetch user list');
        }
    } catch (error) {
        console.error('Error fetching user list:', error);
        return [];
    }
};