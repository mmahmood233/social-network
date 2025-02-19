'use client';

import { FC } from 'react';
import Image from 'next/image';
import styles from './profile.module.css';

interface NotificationsModalProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: {
    id: number;
    userId: number;
    username: string;
    firstName: string;
    lastName: string;
    avatar: string;
  }[];
  onAccept?: (id: number) => void;
  onReject?: (id: number) => void;
}

const NotificationsModal: FC<NotificationsModalProps> = ({
  isOpen,
  onClose,
  notifications,
  onAccept,
  onReject,
}) => {
  if (!isOpen) return null;

  return (
    <div className={styles.modalOverlay}>
      <div className={styles.modalContent}>
        <div className={styles.modalHeader}>
          <h2>Notifications</h2>
          <button onClick={onClose} className={styles.closeButton}>
            ×
          </button>
        </div>
        <div className={styles.notificationsList}>
          {notifications.length === 0 ? (
            <p className={styles.noNotifications}>No notifications</p>
          ) : (
            notifications.map((notification) => (
              <div key={notification.id} className={styles.notificationItem}>
                <div className={styles.userInfo}>
                  <Image
                    src={notification.avatar || '/default-avatar.png'}
                    alt={`${notification.username}'s avatar`}
                    width={40}
                    height={40}
                    className={styles.avatar}
                  />
                  <div className={styles.userDetails}>
                    <span className={styles.userName}>
                      {notification.firstName} {notification.lastName}
                    </span>
                    <span className={styles.userHandle}>@{notification.username}</span>
                  </div>
                </div>
                {onAccept && onReject && (
                  <div className={styles.actionButtons}>
                    <button
                      onClick={() => onAccept(notification.id)}
                      className={styles.acceptButton}
                    >
                      Accept
                    </button>
                    <button
                      onClick={() => onReject(notification.id)}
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
