'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import styles from './profile.module.css';
import NotificationsModal from './NotificationsModal';

interface FollowRequest {
  id: number;
  follower_id: number;
  follower_nickname: string;
  follower_avatar: string;
  status: string;
  created_at: string;
}

interface NotificationsModalRequest {
  id: number;
  userId: number;
  username: string;
  firstName: string;
  lastName: string;
  avatar: string;
}

export default function NotificationsList() {
  const [followRequests, setFollowRequests] = useState<FollowRequest[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const router = useRouter();

  useEffect(() => {
    const fetchFollowRequests = async () => {
      try {
        const response = await fetch('http://localhost:8080/api/follow/requests', {
          credentials: 'include'
        });

        if (response.ok) {
          const data = await response.json();
          if (data.success && Array.isArray(data.requests)) {
            setFollowRequests(data.requests);
          }
        }
      } catch (error) {
        console.error('Error fetching follow requests:', error);
      }
    };

    fetchFollowRequests();
  }, []);

  const handleFollowRequest = async (followerId: number, action: 'accept' | 'reject') => {
    try {
      const response = await fetch('http://localhost:8080/api/follow/request', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          follower_id: followerId,
          action: action
        })
      });

      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          // Remove the request from the list
          setFollowRequests(prev => prev.filter(req => req.follower_id !== followerId));
        }
      }
    } catch (error) {
      console.error('Error handling follow request:', error);
    }
  };

  const handleOpenModal = () => {
    setIsOpen(true);
  };

  const handleCloseModal = () => {
    setIsOpen(false);
  };

  const handleAccept = (requestId: number) => {
    handleFollowRequest(requestId, 'accept');
  };

  const handleReject = (requestId: number) => {
    handleFollowRequest(requestId, 'reject');
  };

  const requestsForModal = followRequests.map((request) => ({
    id: request.id,
    userId: request.follower_id,
    username: request.follower_nickname,
    firstName: '',
    lastName: '',
    avatar: request.follower_avatar,
  }));

  return (
    <div className={styles.notificationsContainer}>
      <h2>Follow Requests</h2>
      {followRequests.length === 0 ? (
        <div className={styles.noRequests}>No pending follow requests</div>
      ) : (
        <div className={styles.requestsList}>
          <button onClick={handleOpenModal} className={styles.openModalButton}>
            Open Modal
          </button>
          <NotificationsModal
            isOpen={isOpen}
            onClose={handleCloseModal}
            notifications={requestsForModal}
            onAccept={handleAccept}
            onReject={handleReject}
          />
          {followRequests.map((request) => (
            <div key={request.id} className={styles.requestItem}>
              <div className={styles.userInfo}>
                <Image
                  src={request.follower_avatar || 'http://localhost:8080/uploads/avatars/avatar.png'}
                  alt={`${request.follower_nickname}'s avatar`}
                  width={40}
                  height={40}
                  className={styles.avatar}
                />
                <span className={styles.nickname}>{request.follower_nickname}</span>
              </div>
              <div className={styles.actions}>
                <button
                  className={styles.acceptButton}
                  onClick={() => handleFollowRequest(request.follower_id, 'accept')}
                >
                  Accept
                </button>
                <button
                  className={styles.rejectButton}
                  onClick={() => handleFollowRequest(request.follower_id, 'reject')}
                >
                  Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
