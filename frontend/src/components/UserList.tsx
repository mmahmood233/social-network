import React, { useEffect, useState } from 'react';
import { fetchUserList } from '../services/userList';
import { User } from '../types';

const UserList: React.FC = () => {
    const [users, setUsers] = useState<User[]>([]);

    useEffect(() => {
        const getUsers = async () => {
            const usersData = await fetchUserList();
            console.log("Fetched users:", usersData); // Log the fetched user data
            setUsers(usersData);
        };

        getUsers();
    }, []);

    return (
        <div className="user-list">
            <h3>Users</h3>
            <ul>
                {users.map((user) => (
                    <li key={user.userId} className={user.status}>
                        {user.nickName || "No Name"} - <span>{user.status}</span>
                    </li>
                ))}
            </ul>
        </div>
    );
};

export default UserList;