import React, { useEffect, useState } from 'react';
import { fetchUserList } from '../services/userList';
import { User } from '../types';

const UserList: React.FC = () => {
    const [users, setUsers] = useState<User[]>([]);

    useEffect(() => {
        const getUsers = async () => {
            const usersData = await fetchUserList();
            console.log("Initial fetched users:", usersData); // Log initial data
            setUsers(usersData);
        };

        getUsers();

        // WebSocket setup
        const ws = new WebSocket("ws://localhost:8800/ws");

        ws.onopen = () => {
            console.log("WebSocket connection opened");
        };

        ws.onmessage = (event) => {
            console.log("Message received:", event.data);
            const message = JSON.parse(event.data);

            if (message.type === "user_status") {
                console.log("Updating user status:", message);

                // Update user status in the state
                setUsers((prevUsers) => {
                    const updatedUsers = prevUsers.map((user) => 
                        user.userId === message.senderId
                            ? { ...user, status: message.content }
                            : user
                    );
                    return updatedUsers;
                });
            }
        };

        ws.onerror = (error) => {
            console.error("WebSocket error:", error);
        };

        ws.onclose = () => {
            console.log("WebSocket connection closed");
        };

        return () => {
            ws.close();
        };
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