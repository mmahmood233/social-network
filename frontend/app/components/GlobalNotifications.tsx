'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { Badge, Button, Dropdown, DropdownTrigger, DropdownMenu, DropdownItem, Avatar } from "@nextui-org/react";
import { BellIcon } from '@heroicons/react/24/outline';
import axios from 'axios';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';
const WS_URL = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:8080';

interface Notification {
  id: number;
  userId: number;
  senderId: number;
  type: string;
  message: string;
  sender: string;
  createdAt: string;
  read: boolean;
  senderAvatar?: string;
}

interface CachedData {
  data: Notification[];
  timestamp: number;
}

interface FollowRequest {
  id: number;
  followerId?: number;
  followerUsername?: string;
  follower_id?: number;
  username?: string;
  avatar?: string;
  createdAt?: string;
  created_at?: string;
  status?: string;
}

const DEFAULT_AVATAR = "http://localhost:8080/uploads/avatars/avatar.png";

const getAvatarUrl = (avatarPath: string | null | undefined) => {
  if (!avatarPath) return DEFAULT_AVATAR;
  
  // If it's already a full URL, return it
  if (avatarPath.startsWith('http://')) {
    return avatarPath;
  }
  
  // Remove any leading slashes and ensure proper path structure
  const cleanPath = avatarPath.replace(/^\/+/, '');
  if (!cleanPath.includes('uploads/avatars/')) {
    if (cleanPath.startsWith('avatars/')) {
      return `http://localhost:8080/uploads/${cleanPath}`;
    } else {
      return `http://localhost:8080/uploads/avatars/${cleanPath}`;
    }
  }
  
  return `http://localhost:8080/${cleanPath}`;
};

export default function GlobalNotifications() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const router = useRouter();
  const socketRef = useRef<WebSocket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const notificationsCache = useRef<CachedData | null>(null);
  const heartbeatIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  // Define a simple function to check if chatting with a user
  const isChattingWith = (userId: number) => {
    // Check if we're on a chat page with this user
    if (typeof window !== 'undefined') {
      const isOnChatPage = window.location.pathname.includes('/chat');
      const urlParams = new URLSearchParams(window.location.search);
      const urlUserId = parseInt(urlParams.get('userId') || '0');
      return isOnChatPage && urlUserId === userId;
    }
    return false;
  };
  const [followRequestLoading, setFollowRequestLoading] = useState<number | null>(null);
  const [followRequests, setFollowRequests] = useState<FollowRequest[]>([]);
  const [unreadRequestsCount, setUnreadRequestsCount] = useState(0);
  const [totalUnreadCount, setTotalUnreadCount] = useState(0);

  const fetchNotifications = useCallback(async (force = false) => {
    console.log('Fetching notifications...');

    try {
      const response = await axios.get(`${BASE_URL}/api/notifications`, {
        withCredentials: true,
        params: { _t: Date.now() }
      });

      if (response.data.success) {
        const allNotifications = response.data.notifications || [];
        console.log('Notifications fetched:', allNotifications.length);

        // Check for new notifications by comparing with current state
        if (notificationsCache.current) {
          const currentIds = new Set(notificationsCache.current.data.map((n: Notification) => n.id));
          const newNotifications = allNotifications.filter((n: Notification) => !currentIds.has(n.id));
          
          // Dispatch banner notifications for new notifications
          newNotifications.forEach((notification: Notification) => {
            const bannerEvent = new CustomEvent('bannerNotification', { 
              detail: {
                type: notification.type,
                message: notification.message,
                senderName: notification.sender,
                senderId: notification.senderId
              } 
            });
            window.dispatchEvent(bannerEvent);
          });
        }

        // Update the cache
        notificationsCache.current = {
          data: allNotifications,
          timestamp: Date.now()
        };

        // Update state
        setNotifications(allNotifications);
        
        // Count unread notifications
        const unreadCount = allNotifications.filter((n: Notification) => !n.read).length;
        setUnreadCount(unreadCount);
        
        // Update total unread count
        updateTotalUnreadCount(unreadCount, unreadRequestsCount);
      }
    } catch (error) {
      console.error('Error fetching notifications:', error);
    }
  }, [unreadRequestsCount]);

  // Fetch follow requests
  const fetchFollowRequests = useCallback(async () => {
    try {
      console.log('Fetching follow requests...');
      const response = await fetch(`${BASE_URL}/api/follow-requests`, {
        method: 'GET',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        }
      });

      if (!response.ok) {
        if (response.status === 401) {
          router.replace('/login');
          return;
        }
        console.error('Failed to fetch follow requests:', response.status);
        return;
      }

      const data = await response.json();
      console.log('Follow requests response:', data);

      if (data.success && data.requests) {
        // Filter requests by status to get only pending ones
        const pending = data.requests.filter((req: any) => req.status === 'pending');
        setFollowRequests(pending);
        setUnreadRequestsCount(pending.length);
        
        // Update total unread count
        updateTotalUnreadCount(unreadCount, pending.length);
      }
    } catch (error) {
      console.error('Error fetching follow requests:', error);
    }
  }, [router, unreadCount]);

  // Update total unread count
  const updateTotalUnreadCount = (notifCount: number, requestCount: number) => {
    setTotalUnreadCount(notifCount + requestCount);
  };

  // Function to handle follow request response
  const handleFollowRequestResponse = async (requestId: number, accept: boolean) => {
    console.log('[DEBUG] Handling follow request response:', { requestId, accept });
    setFollowRequestLoading(requestId);
    
    try {
      // Find the request in our state
      const targetRequest = followRequests.find(req => req.id === requestId);
      if (!targetRequest) {
        console.error('Follow request not found:', requestId);
        setFollowRequestLoading(null);
        return;
      }
      
      // Use the correct endpoint based on accept/reject
      const endpoint = accept 
        ? `${BASE_URL}/api/follow/accept` 
        : `${BASE_URL}/api/follow/reject`;
      
      const response = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          requestId
        })
      });
      
      const data = await response.json();
      
      if (response.ok && data.success) {
        // Remove the request from the list
        setFollowRequests(prev => prev.filter(req => req.id !== requestId));
        
        // Update unread count
        setUnreadRequestsCount(prev => Math.max(0, prev - 1));
        
        // Update total unread count
        updateTotalUnreadCount(unreadCount, Math.max(0, unreadRequestsCount - 1));
        
        // Show success message
        toast.success(accept ? 
          `You accepted ${targetRequest.username || targetRequest.followerUsername}'s follow request` : 
          `You declined ${targetRequest.username || targetRequest.followerUsername}'s follow request`
        );
        
        // Find and mark related notification as read
        const notification = notifications.find(
          n => n.type === 'follow_request' && extractRequestIdFromMessage(n.message) === requestId
        );
        
        if (notification) {
          markAsRead(notification.id);
        }
        
        // Refresh notifications to ensure UI is up to date
        fetchNotifications(true);
      } else {
        toast.error(data.error || 'Failed to respond to follow request');
      }
    } catch (error) {
      console.error('Error responding to follow request:', error);
      toast.error('An error occurred while responding to the follow request');
    } finally {
      setFollowRequestLoading(null);
    }
  };

  const handleWebSocketMessage = useCallback((event: MessageEvent) => {
    try {
      const data = JSON.parse(event.data);
      console.log('Direct WebSocket message received in GlobalNotifications:', data);

      // Handle follow events
      if (data.type === 'follow') {
        console.log('Received follow event:', data);
        
        // Check if this follow event is relevant to the current user
        if (data.content && (data.content.targetUserId || data.content.followerUserId)) {
          // If the current user is being followed and it's a pending request
          if (data.content.status === 'pending') {
            // Show toast notification
            toast.success(`${data.content.followerUsername || 'Someone'} sent you a follow request`);
            
            // Update notification count
            setUnreadCount(prev => prev + 1);
            
            // Refresh notifications to update UI
            fetchNotifications(true);
          } else if (data.content.status === 'accepted') {
            // Show toast notification for accepted follow
            toast.success(`${data.content.targetUsername || 'Someone'} accepted your follow request`);
            
            // Refresh notifications to update UI
            fetchNotifications(true);
          } else if (data.content.status === 'declined') {
            // Show toast notification for declined follow
            toast.success(`${data.content.targetUsername || 'Someone'} declined your follow request`);
            
            // Refresh notifications to update UI
            fetchNotifications(true);
          }
        }
      }

      // Check if this is a chat message and if we're actively chatting with the sender
      if (data.type === 'message') {
        // Convert sender ID to a number for comparison
        const senderId = typeof data.senderId === 'string' ? parseInt(data.senderId) : data.senderId;
        
        // Multiple checks to ensure we don't show notifications when in active chat
        // 1. Check using the isChattingWith function
        const activelyChattingWithContext = isChattingWith(senderId);
        
        // 2. Check using localStorage/sessionStorage as fallback
        const activeChatFromStorage = parseInt(localStorage.getItem('activeChat') || '0');
        const activelyChattingWithStorage = activeChatFromStorage === senderId;
        
        // 3. Check URL for chat with this user
        const isOnChatPage = window.location.pathname.includes('/chat');
        const urlParams = new URLSearchParams(window.location.search);
        const urlUserId = parseInt(urlParams.get('userId') || '0');
        const activelyChattingWithUrl = isOnChatPage && urlUserId === senderId;
        
        // Log all checks for debugging
        console.log('GlobalNotifications: Chat notification checks:', {
          senderId,
          activelyChattingWithContext,
          activelyChattingWithStorage,
          activelyChattingWithUrl
        });
        
        // If we're not actively chatting with this user, show a notification
        if (!activelyChattingWithContext && !activelyChattingWithStorage && !activelyChattingWithUrl) {
          console.log('Showing notification for message from user', senderId);
          
          // Create a notification for the message
          const notification = {
            type: 'message',
            message: data.message || 'You received a new message',
            senderName: data.senderName || 'Someone',
            senderId: senderId
          };
          
          // Dispatch a banner notification event
          const bannerEvent = new CustomEvent('bannerNotification', { 
            detail: notification
          });
          window.dispatchEvent(bannerEvent);
          
          // Refresh notifications to update the UI
          fetchNotifications(true);
        } else {
          console.log('Suppressing notification because user is actively chatting with sender', senderId);
        }
      }
    } catch (error) {
      console.error('Error handling WebSocket message in GlobalNotifications:', error);
    }
  }, [fetchNotifications]);

  // Initialize WebSocket connection
  useEffect(() => {
    // Disable WebSocket connection to prevent issues
    console.log('WebSocket connection disabled in GlobalNotifications');
    return;
    
    /*
    const connectWebSocket = () => {
      console.log('Connecting to WebSocket in GlobalNotifications...');
      try {
        const ws = new WebSocket(`${WS_URL}/ws`);
        
        ws.onopen = () => {
          console.log('WebSocket connected in GlobalNotifications');
          setIsConnected(true);
          socketRef.current = ws;
          
          // Send identify message
          const userId = localStorage.getItem('userId');
          if (userId) {
            console.log('Sending identify message with userId:', userId);
            ws.send(JSON.stringify({
              type: 'identify',
              content: {
                userId: userId,
                component: 'GlobalNotifications'
              }
            }));
          } else {
            console.warn('No userId found in localStorage for WebSocket identification');
          }
          
          // Setup heartbeat
          if (heartbeatIntervalRef.current) {
            clearInterval(heartbeatIntervalRef.current);
          }
          
          heartbeatIntervalRef.current = setInterval(() => {
            if (ws.readyState === WebSocket.OPEN) {
              console.log('Sending heartbeat from GlobalNotifications');
              ws.send(JSON.stringify({ type: 'heartbeat' }));
            }
          }, 30000);
        };
        
        ws.onmessage = handleWebSocketMessage;
        
        ws.onclose = (event) => {
          console.log('WebSocket disconnected in GlobalNotifications. Code:', event.code, 'Reason:', event.reason);
          setIsConnected(false);
          socketRef.current = null;
          
          // Clear heartbeat
          if (heartbeatIntervalRef.current) {
            clearInterval(heartbeatIntervalRef.current);
            heartbeatIntervalRef.current = null;
          }
          
          // Attempt to reconnect unless it was a normal closure
          if (event.code !== 1000) {
            console.log('Scheduling reconnect attempt...');
            if (reconnectTimeoutRef.current) {
              clearTimeout(reconnectTimeoutRef.current);
            }
            
            reconnectTimeoutRef.current = setTimeout(() => {
              console.log('Attempting to reconnect WebSocket...');
              connectWebSocket();
            }, 5000);
          }
        };
        
        ws.onerror = (error) => {
          console.error('WebSocket error in GlobalNotifications:', error);
        };
      } catch (error) {
        console.error('Error creating WebSocket connection in GlobalNotifications:', error);
        
        // Schedule reconnect attempt
        if (reconnectTimeoutRef.current) {
          clearTimeout(reconnectTimeoutRef.current);
        }
        
        reconnectTimeoutRef.current = setTimeout(() => {
          console.log('Attempting to reconnect WebSocket after error...');
          connectWebSocket();
        }, 5000);
      }
    };
    
    connectWebSocket();
    
    // Cleanup function
    return () => {
      console.log('Cleaning up WebSocket connection in GlobalNotifications');
      
      if (heartbeatIntervalRef.current) {
        clearInterval(heartbeatIntervalRef.current);
        heartbeatIntervalRef.current = null;
      }
      
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
      
      if (socketRef.current && (socketRef.current.readyState === WebSocket.OPEN || socketRef.current.readyState === WebSocket.CONNECTING)) {
        console.log('Closing WebSocket connection');
        socketRef.current.close(1000, 'Component unmounting');
      }
    };
    */
  }, [handleWebSocketMessage]);

  useEffect(() => {
    console.log('GlobalNotifications component mounted');

    fetchNotifications(true);
    fetchFollowRequests();

    const handleWebSocketNotification = (event: CustomEvent) => {
      console.log('Received custom notification event:', event.detail);
      fetchNotifications(true);
      fetchFollowRequests();
    };

    window.addEventListener('newNotification', handleWebSocketNotification as EventListener);
    window.addEventListener('refreshNotifications', () => {
      fetchNotifications(true);
      fetchFollowRequests();
    });

    const interval = setInterval(() => {
      fetchNotifications(true);
      fetchFollowRequests();
    }, 5000);

    return () => {
      clearInterval(interval);
      window.removeEventListener('newNotification', handleWebSocketNotification as EventListener);
      window.removeEventListener('refreshNotifications', () => {
        fetchNotifications(true);
        fetchFollowRequests();
      });
    };
  }, [fetchNotifications, fetchFollowRequests]);

  const renderNotificationContent = () => {
    // If there are no notifications and no follow requests, show a message
    if (notifications.length === 0 && followRequests.length === 0) {
      return (
        <DropdownItem key="no-notifications" className="py-4 text-center">
          No notifications
        </DropdownItem>
      );
    }

    // Create an array of dropdown items
    const dropdownItems = [];

    // Add follow requests section if there are any
    if (followRequests.length > 0) {
      // Add follow requests header
      dropdownItems.push(
        <DropdownItem key="follow-requests-header" className="py-2 px-4 bg-gray-50 dark:bg-gray-800" isReadOnly>
          Follow Requests ({followRequests.length})
        </DropdownItem>
      );

      // Add follow request items
      followRequests.forEach(request => {
        dropdownItems.push(
          <DropdownItem 
            key={`follow-request-${request.id}`} 
            className="py-2 bg-blue-50 dark:bg-blue-900/20"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full overflow-hidden bg-gray-200 flex-shrink-0">
                <Avatar 
                  src={getAvatarUrl(request.avatar)} 
                  alt={request.username || request.followerUsername || 'User'} 
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex justify-between items-start">
                  <p className="font-medium text-sm truncate">{request.username || request.followerUsername}</p>
                  <p className="text-xs text-gray-500 flex-shrink-0 ml-2">
                    {new Date(request.createdAt || request.created_at || '').toLocaleString()}
                  </p>
                </div>
                <p className="text-sm text-gray-700 dark:text-gray-300 mt-1">
                  wants to follow you
                </p>
                <div className="flex gap-2 mt-2">
                  <Button 
                    size="sm" 
                    color="success" 
                    variant="flat"
                    isLoading={followRequestLoading === request.id}
                    onPress={() => handleFollowRequestResponse(request.id, true)}
                  >
                    Accept
                  </Button>
                  <Button 
                    size="sm" 
                    color="danger" 
                    variant="flat"
                    isLoading={followRequestLoading === request.id}
                    onPress={() => handleFollowRequestResponse(request.id, false)}
                  >
                    Reject
                  </Button>
                </div>
              </div>
            </div>
          </DropdownItem>
        );
      });
    }

    // Add notifications header if there are any
    if (notifications.length > 0) {
      dropdownItems.push(
        <DropdownItem key="notifications-header" className="py-2 px-4 bg-gray-50 dark:bg-gray-800" isReadOnly>
          Notifications ({notifications.length})
        </DropdownItem>
      );

      // Add notification items
      notifications.forEach(notification => {
        dropdownItems.push(
          <DropdownItem 
            key={`notification-${notification.id}`} 
            className={`py-2 ${!notification.read ? 'bg-blue-50 dark:bg-blue-900/20' : ''}`}
            onPress={() => markAsRead(notification.id)}
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full overflow-hidden bg-gray-200 flex-shrink-0">
                <img 
                  src={getAvatarUrl(notification.senderAvatar)} 
                  alt={notification.sender || 'User'} 
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex justify-between items-start">
                  <p className="font-medium text-sm truncate">{notification.sender}</p>
                  <p className="text-xs text-gray-500 flex-shrink-0 ml-2">{new Date(notification.createdAt).toLocaleString()}</p>
                </div>
                <p className="text-sm text-gray-700 dark:text-gray-300 mt-1">
                  {notification.message}
                </p>
              </div>
            </div>
            {notification.type === 'follow_request' && (
              <div className="flex gap-2 mt-2">
                <Button 
                  size="sm" 
                  color="success" 
                  variant="flat"
                  isLoading={followRequestLoading === extractRequestIdFromMessage(notification.message)}
                  onPress={() => {
                    const requestId = extractRequestIdFromMessage(notification.message);
                    if (requestId) {
                      updateFollowRequestInDatabase(requestId, 'accept').then(success => {
                        if (success) {
                          handleFollowRequestResponse(requestId, true);
                        }
                      });
                    }
                  }}
                >
                  Accept
                </Button>
                <Button 
                  size="sm" 
                  color="danger" 
                  variant="flat"
                  isLoading={followRequestLoading === extractRequestIdFromMessage(notification.message)}
                  onPress={() => {
                    const requestId = extractRequestIdFromMessage(notification.message);
                    if (requestId) {
                      updateFollowRequestInDatabase(requestId, 'reject').then(success => {
                        if (success) {
                          handleFollowRequestResponse(requestId, false);
                        }
                      });
                    }
                  }}
                >
                  Reject
                </Button>
              </div>
            )}
          </DropdownItem>
        );
      });
    }

    return dropdownItems;
  };

  // Helper function to extract request ID from notification message
  const extractRequestIdFromMessage = (message: string): number | null => {
    // First try the standard format with requestId:123
    const match = message.match(/requestId:(\d+)/);
    if (match) {
      return parseInt(match[1]);
    }
    
    // If that fails, try to find any number in the message as a fallback
    const fallbackMatch = message.match(/\b(\d+)\b/);
    if (fallbackMatch) {
      console.log('[DEBUG] Using fallback extraction for request ID:', fallbackMatch[1]);
      return parseInt(fallbackMatch[1]);
    }
    
    console.log('[DEBUG] Could not extract request ID from message:', message);
    return null;
  };

  const markAsRead = async (notificationId: number) => {
    try {
      // Use the markread endpoint without the notification ID in the path
      const response = await axios.post(
        `${BASE_URL}/api/notifications/read`,
        {
          notificationId: notificationId
        },
        {
          withCredentials: true
        }
      );

      if (response.data.success) {
        // Update local state to mark notification as read
        setNotifications(prev => 
          prev.map(n => 
            n.id === notificationId 
              ? { ...n, read: true } 
              : n
          )
        );
        
        // Update unread count
        setUnreadCount(prev => Math.max(0, prev - 1));
        
        console.log('Notification marked as read:', notificationId);
      }
    } catch (error) {
      console.error('Error marking notification as read:', error);
    }
  };

  const updateFollowRequestInDatabase = async (requestId: number, action: 'accept' | 'reject' | 'cancel') => {
    try {
      // Log the request details for debugging
      console.log('[DEBUG] Processing follow request:', { requestId, action });
      
      let endpoint = '';
      let payload: { targetUserId?: number | string; userId?: number | string; accept?: boolean } = {};
      
      if (action === 'cancel') {
        // For canceling a follow request
        endpoint = `${BASE_URL}/api/follow-requests/cancel`;
        payload = {
          targetUserId: String(requestId) // Convert to string to ensure consistent type handling
        };
      } else {
        // For accepting or rejecting a follow request
        endpoint = `${BASE_URL}/api/follow/respond-by-user`;
        payload = {
          userId: String(requestId), // Convert to string to ensure consistent type handling
          accept: action === 'accept'
        };
      }
      
      console.log('[DEBUG] Sending request to endpoint:', endpoint);
      console.log('[DEBUG] Request payload:', payload);
      
      const response = await axios.post(endpoint, payload, {
        withCredentials: true
      });

      console.log('[DEBUG] Follow request response:', response.status, response.data);

      if (response.data.success) {
        console.log(`[DEBUG] Follow request ${action} successful in database`);
        
        // Delete the notification after successful processing
        try {
          const notificationId = notifications.find(
            n => n.type === 'follow_request' && extractRequestIdFromMessage(n.message) === requestId
          )?.id;
          
          if (notificationId) {
            console.log('[DEBUG] Deleting notification:', notificationId);
            await axios.post(
              `${BASE_URL}/api/notifications/delete`,
              { notificationId },
              { withCredentials: true }
            );
          }
        } catch (error) {
          console.error('[DEBUG] Error deleting notification:', error);
        }
        
        // Refresh notifications list
        fetchNotifications(true);
        
        return true;
      } else {
        console.error(`[DEBUG] Failed to ${action} follow request in database:`, response.data.error);
        return false;
      }
    } catch (error) {
      console.error(`[DEBUG] Error ${action}ing follow request in database:`, error);
      return false;
    }
  };

  return (
    <Dropdown isOpen={isDropdownOpen} onOpenChange={setIsDropdownOpen}>
      <DropdownTrigger>
        <Button 
          isIconOnly 
          variant="light" 
          className="relative"
          aria-label="Notifications"
        >
          <BellIcon className="h-6 w-6" />
          {(totalUnreadCount > 0) && (
            <Badge 
              color="danger" 
              size="sm"
              className="absolute -top-1 -right-1 rounded-full"
            >
              {totalUnreadCount}
            </Badge>
          )}
        </Button>
      </DropdownTrigger>
      <DropdownMenu 
        aria-label="Notifications" 
        className="w-80 max-h-[80vh] overflow-y-auto"
      >
        {renderNotificationContent()}
      </DropdownMenu>
    </Dropdown>
  );
}
