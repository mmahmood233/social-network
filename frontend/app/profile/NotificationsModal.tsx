'use client';

import { FC, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import styles from './profile.module.css';

interface Notification {
  id: string;
  type: 'like' | 'dislike' | 'comment' | 'follow_request';
  fromUser: string;
  toUser: string;
  postId?: string;
  commentId?: string;
  message: string;
  timestamp: number;
  isRead: boolean;
  avatar?: string;
  firstName?: string;
  lastName?: string;
}

interface NotificationsModalProps {
  isOpen: boolean;
  onClose: () => void;
  username: string;
}

const NotificationsModal: FC<NotificationsModalProps> = ({
  isOpen,
  onClose,
  username,
}) => {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const ws = useRef<WebSocket | null>(null);

  useEffect(() => {
    if (isOpen) {
      fetchNotifications();
      setupWebSocket();
    }

    return () => {
      if (ws.current) {
        ws.current.close();
      }
    };
  }, [isOpen, username]);

  const setupWebSocket = () => {
    ws.current = new WebSocket(`ws://localhost:8080/ws/profile?username=${username}`);

    ws.current.onmessage = (event) => {
      const notification = JSON.parse(event.data);
      setNotifications(prev => [notification, ...prev]);
      setUnreadCount(prev => prev + 1);
    };

    ws.current.onclose = () => {
      // Attempt to reconnect after a delay
      setTimeout(setupWebSocket, 3000);
    };
  };

  const fetchNotifications = async () => {
    try {
      const response = await fetch('http://localhost:8080/api/notifications');
      if (response.ok) {
        const data = await response.json();
        setNotifications(data);
        setUnreadCount(data.filter((n: Notification) => !n.isRead).length);
      }
    } catch (error) {
      console.error('Error fetching notifications:', error);
    }
  };

  const handleNotificationClick = async (notificationId: string) => {
    try {
      await fetch('/api/notifications/mark-read', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notificationId }),
      });

      setNotifications(prev =>
        prev.map(n =>
          n.id === notificationId ? { ...n, isRead: true } : n
        )
      );
      setUnreadCount(prev => Math.max(0, prev - 1));
    } catch (error) {
      console.error('Error marking notification as read:', error);
    }
  };

  const getNotificationMessage = (notification: Notification) => {
    switch (notification.type) {
      case 'like':
        return `${notification.fromUser} liked your post`;
      case 'dislike':
        return `${notification.fromUser} disliked your post`;
      case 'comment':
        return `${notification.fromUser} commented on your post`;
      case 'follow_request':
        return `${notification.fromUser} wants to follow you`;
      default:
        return notification.message;
    }
  };

  if (!isOpen) return null;

  return (
    <div className={styles.modalOverlay}>
      <div className={styles.modalContent}>
        <div className={styles.modalHeader}>
          <h2>Notifications {unreadCount > 0 && `(${unreadCount})`}</h2>
          <button onClick={onClose} className={styles.closeButton}>
            ×
          </button>
        </div>
        <div className={styles.notificationsList}>
          {notifications.length === 0 ? (
            <p className={styles.noNotifications}>No notifications</p>
          ) : (
            notifications.map((notification) => (
              <div
                key={notification.id}
                className={`${styles.notificationItem} ${!notification.isRead ? styles.unread : ''}`}
                onClick={() => handleNotificationClick(notification.id)}
              >
                <div className={styles.userInfo}>
                  <Image
                    src={notification.avatar || '/default-avatar.png'}
                    alt={`${notification.fromUser}'s avatar`}
                    width={40}
                    height={40}
                    className={styles.avatar}
                  />
                  <div className={styles.userDetails}>
                    <span className={styles.notificationMessage}>
                      {getNotificationMessage(notification)}
                    </span>
                    <span className={styles.timestamp}>
                      {new Date(notification.timestamp).toLocaleString()}
                    </span>
                  </div>
                </div>
                {notification.type === 'follow_request' && (
                  <div className={styles.actionButtons}>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        // Handle accept follow request
                      }}
                      className={styles.acceptButton}
                    >
                      Accept
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        // Handle reject follow request
                      }}
                      className={styles.rejectButton}
                    >
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export default NotificationsModal;
