'use client';

import { useState, useEffect } from 'react';
import styles from './profile.module.css';

interface Notification {
  id: number;
  content: string;
  created_at: string;
  is_read: boolean;
}

export default function NotificationsList() {
  const [notifications, setNotifications] = useState<Notification[]>([]);

  useEffect(() => {
    fetchNotifications();
  }, []);

  const fetchNotifications = async () => {
    try {
      const response = await fetch('http://localhost:8080/api/notifications');
      if (response.ok) {
        const data = await response.json();
        setNotifications(data);
      }
    } catch (error) {
      console.error('Error fetching notifications:', error);
    }
  };

  return (
    <div className={styles.notificationsContainer}>
      <h2>Notifications</h2>
      {notifications.length === 0 ? (
        <p>No notifications</p>
      ) : (
        <ul className={styles.notificationsList}>
          {notifications.map((notification) => (
            <li key={notification.id} className={styles.notificationItem}>
              <p>{notification.content}</p>
              <span className={styles.timestamp}>{new Date(notification.created_at).toLocaleString()}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
