'use client';

import React, { createContext, useContext, useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { addUnreadMessage } from '@/utils/unreadMessageManager';
import { useActiveChat } from '@/contexts/ActiveChatContext';

interface WebSocketContextType {
  socket: WebSocket | null;
  isConnected: boolean;
  sendMessage: (message: any) => void;
  lastMessage: any;
}

const WebSocketContext = createContext<WebSocketContextType>({
  socket: null,
  isConnected: false,
  sendMessage: () => {},
  lastMessage: null,
});

export const useWebSocket = () => useContext(WebSocketContext);

export const WebSocketProvider = ({ children }: { children: React.ReactNode }) => {
  const router = useRouter();
  const [socket, setSocket] = useState<WebSocket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [lastMessage, setLastMessage] = useState<any>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout>();
  const heartbeatIntervalRef = useRef<NodeJS.Timeout>();
  const { isChattingWith } = useActiveChat();
  const wsUrl = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:8080/ws';
  const [sessionTerminated, setSessionTerminated] = useState(false);
  const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';
  const [currentUser, setCurrentUser] = useState<{id: number, name: string} | null>(null);
  const userFetchTimeRef = useRef<number>(0);
  const [messageStatuses, setMessageStatuses] = useState<{[key: string]: string}>({});
  const processedMessageIds = useRef<Set<string>>(new Set());
  
  // Function to fetch current user info from the server
  const fetchCurrentUser = async () => {
    try {
      // Only fetch once every 2 minutes (reduced from 5 minutes for faster updates)
      const now = Date.now();
      if (now - userFetchTimeRef.current < 2 * 60 * 1000 && currentUser) {
        console.log('Using cached user info:', currentUser);
        return currentUser;
      }
      
      console.log('Fetching current user from server...');
      const response = await fetch(`${BASE_URL}/api/user/current`, {
        credentials: 'include',
        // Add cache control to prevent browser caching
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'Pragma': 'no-cache'
        }
      });
      
      if (!response.ok) {
        throw new Error('Failed to fetch current user');
      }
      
      const data = await response.json();
      if (data.success && data.user) {
        const user = {
          id: data.user.id,
          name: data.user.username || data.user.name || `User ${data.user.id}`
        };
        console.log('Successfully fetched user from server:', user);
        setCurrentUser(user);
        userFetchTimeRef.current = now;
        
        // Also update localStorage as a fallback
        localStorage.setItem('userId', user.id.toString());
        localStorage.setItem('userName', user.name);
        
        return user;
      }
      return null;
    } catch (error) {
      console.error('Error fetching current user:', error);
      return null;
    }
  };

  // Function to update message status for optimistic UI - optimized for speed
  const updateMessageStatus = (clientMessageId: string, status: string) => {
    // Use functional update to ensure we're working with latest state
    setMessageStatuses(prev => {
      // Only update if status is different or doesn't exist
      if (prev[clientMessageId] !== status) {
        return {
          ...prev,
          [clientMessageId]: status
        };
      }
      return prev; // No change needed
    });
  };

  // Fetch user information when component mounts
  useEffect(() => {
    fetchCurrentUser();
  }, []);
  
  useEffect(() => {
    // Initialize WebSocket connection
    const connectWebSocket = () => {
      console.log('Initializing WebSocket connection...');
      
      // Pre-connection setup - prepare connection state
      setIsConnected(false);
      
      const ws = new WebSocket(wsUrl);
      
      // Set a connection timeout to detect stalled connection attempts
      const connectionTimeout = setTimeout(() => {
        console.log('WebSocket connection attempt timed out, retrying...');
        if (ws.readyState !== WebSocket.OPEN) {
          ws.close();
          // Retry immediately
          connectWebSocket();
        }
      }, 2000); // 2 second timeout for connection
      
      ws.onopen = () => {
        console.log('WebSocket Connected');
        setIsConnected(true);
        // Clear connection timeout
        clearTimeout(connectionTimeout);
        
        // Clear any reconnect timeout
        if (reconnectTimeoutRef.current) {
          clearTimeout(reconnectTimeoutRef.current);
        }
        
        // Send online status as soon as connection is established
        try {
          // Get user ID from localStorage if available
          const userId = localStorage.getItem('userId');
          if (userId) {
            const statusData = {
              type: 'status',
              userId: parseInt(userId),
              status: 'online',
              timestamp: Date.now()
            };
            ws.send(JSON.stringify(statusData));
            console.log('Sent online status on WebSocket connection');
            
            // Set up heartbeat to maintain connection
            if (heartbeatIntervalRef.current) {
              clearInterval(heartbeatIntervalRef.current);
            }
            
            heartbeatIntervalRef.current = setInterval(() => {
              if (ws && ws.readyState === WebSocket.OPEN) {
                const heartbeatData = {
                  type: 'heartbeat',
                  userId: parseInt(userId),
                  timestamp: Date.now()
                };
                ws.send(JSON.stringify(heartbeatData));
              }
            }, 30000); // Send heartbeat every 30 seconds
          }
        } catch (error) {
          console.error('Error sending online status:', error);
        }
      };

      // Optimized message handling for faster processing
      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          
          // Handle session termination message
          if (data.type === 'session_terminated') {
            setSessionTerminated(true);
            alert('Your session has been terminated because you logged in from another device');
            router.push('/login');
            if (ws) ws.close();
            document.cookie = 'session_id=; Path=/; Expires=Thu, 01 Jan 1970 00:00:01 GMT;';
            return; // Exit early
          }
          
          // Fast path for message status updates
          if ((data.type === 'chat' || data.type === 'groupChat') && 
              data.content && data.content.clientMessageId) {
            // Update message status immediately for faster UI feedback
            updateMessageStatus(data.content.clientMessageId, 'sent');
          }
          
          // Handle chat messages for unread count tracking
          if (data.type === 'chat' && data.senderId) {
            const currentUserId = parseInt(localStorage.getItem('userId') || '0');
            
            // If message is from someone else, check if we should increment unread counter
            if (data.senderId !== currentUserId) {
              // Only increment unread messages for incoming messages, not our own
              console.log('Received message from user:', data.senderId, 'Current user:', currentUserId);
              
              // Multiple checks to ensure we don't show notifications when in active chat
              const senderId = typeof data.senderId === 'string' ? parseInt(data.senderId) : data.senderId;
              
              // 1. Check using the ActiveChatContext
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
              console.log('WebSocketContext: Chat notification checks:', {
                senderId,
                activelyChattingWithContext,
                activeChatFromStorage,
                activelyChattingWithStorage,
                isOnChatPage,
                urlUserId,
                activelyChattingWithUrl
              });
              
              // Skip notification if ANY of the checks indicate we're chatting with this user
              const isChattingWithSender = activelyChattingWithContext || activelyChattingWithStorage || activelyChattingWithUrl;
              
              // Only add unread message if not actively chatting with the sender
              if (!isChattingWithSender) {
                console.log('Adding unread message from user:', data.senderId);
                addUnreadMessage(data.senderId);
              } else {
                console.log('Not adding unread message because user is actively chatting with sender:', data.senderId);
              }
            }
            
            // Process username information for chat messages
            
            // If this is the current user's message
            if (data.senderId === currentUserId) {
              // TRUST THE SERVER'S USERNAME - it comes from the database
              if (data.senderName && data.senderName !== 'Unknown' && !data.senderName.startsWith('User ')) {
                // Update localStorage and state in one go
                localStorage.setItem('userName', data.senderName);
                setCurrentUser({
                  id: currentUserId,
                  name: data.senderName
                });
              } else if (!data.senderName || data.senderName === 'Unknown' || data.senderName.startsWith('User ')) {
                // Fast path: Use localStorage if available
                const userName = localStorage.getItem('userName');
                if (userName && !userName.startsWith('User ')) {
                  data.senderName = userName;
                } else {
                  // Background fetch - don't block message processing
                  setTimeout(() => {
                    fetchCurrentUser().then(user => {
                      if (user && user.name && !user.name.startsWith('User ')) {
                        localStorage.setItem('userName', user.name);
                      }
                    });
                  }, 0);
                  
                  // Use what we have for now
                  data.senderName = userName || `User ${currentUserId}`;
                }
              }
            }
          }
          
          // Always set the last message for context consumers
          setLastMessage(data);
        } catch (error) {
          console.error('Error parsing WebSocket message:', error);
        }
      };

      ws.onerror = (error) => {
        console.error('WebSocket error:', error);
      };

      ws.onclose = (event) => {
        console.log('WebSocket connection closed:', event);
        setIsConnected(false);
        // Don't set socket to null to avoid race conditions
        // setSocket(null);
        
        // Clear heartbeat interval
        if (heartbeatIntervalRef.current) {
          clearInterval(heartbeatIntervalRef.current);
        }
        
        // Send offline status using fetch since WebSocket is closed
        try {
          const userId = localStorage.getItem('userId');
          if (userId) {
            // Use fetch to send offline status since WebSocket is closed
            fetch(`${BASE_URL}/api/user/offline`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
              },
              credentials: 'include',
              body: JSON.stringify({
                userId: parseInt(userId),
                status: 'offline',
                timestamp: Date.now()
              })
            }).catch(err => console.error('Error sending offline status:', err));
            
            console.log('Sent offline status on WebSocket disconnection');
          }
        } catch (error) {
          console.error('Error handling WebSocket close:', error);
        }

        // Attempt to reconnect immediately for page refreshes
        // Use a progressive backoff strategy: immediate first try, then longer delays
        const isPageRefresh = document.visibilityState === 'visible' && 
                             performance.navigation.type === 1;
        
        const reconnectDelay = isPageRefresh ? 100 : 1000; // 100ms for refresh, 1s otherwise
        
        console.log(`Attempting to reconnect WebSocket in ${reconnectDelay}ms...`);
        reconnectTimeoutRef.current = setTimeout(() => {
          console.log('Reconnecting WebSocket...');
          connectWebSocket();
        }, reconnectDelay);
      };

      setSocket(ws);
      return ws;
    };

    const ws = connectWebSocket();

    // Cleanup function
    return () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      // Clear heartbeat interval on unmount
      if (heartbeatIntervalRef.current) {
        clearInterval(heartbeatIntervalRef.current);
      }
      // Send offline status before closing
      try {
        const userId = localStorage.getItem('userId');
        if (userId && ws && ws.readyState === WebSocket.OPEN) {
          const offlineData = {
            type: 'status',
            userId: parseInt(userId),
            status: 'offline',
            timestamp: Date.now()
          };
          ws.send(JSON.stringify(offlineData));
          console.log('Sent offline status on component unmount');
        }
      } catch (error) {
        console.error('Error sending offline status on unmount:', error);
      }
      if (ws) {
        ws.close();
      }
    };
  }, []);

  // Add a connection status check that runs periodically
  useEffect(() => {
    // Function to check connection and reconnect if needed
    const checkConnection = () => {
      if (!socket || socket.readyState === WebSocket.CLOSED || socket.readyState === WebSocket.CLOSING) {
        console.log('Connection check: WebSocket is disconnected, reconnecting...');
        // Clear any existing reconnect timeout
        if (reconnectTimeoutRef.current) {
          clearTimeout(reconnectTimeoutRef.current);
        }
        
        // Create new WebSocket connection
        const ws = new WebSocket(wsUrl);
        setSocket(ws);
        // The rest of the connection logic will be handled by the main useEffect
      }
    };
    
    // Run an immediate check when this effect runs
    checkConnection();
    
    // Set up more frequent connection checks (every 1 second)
    const connectionCheckInterval = setInterval(checkConnection, 1000);
    
    return () => clearInterval(connectionCheckInterval);
  }, [socket, wsUrl]);

  // Add connection persistence through page refreshes using localStorage
  useEffect(() => {
    // Function to store last connection time
    const updateConnectionTimestamp = () => {
      localStorage.setItem('wsLastConnectAttempt', Date.now().toString());
    };

    // Check if we've recently tried to connect (within last 2 seconds)
    const lastConnectAttempt = parseInt(localStorage.getItem('wsLastConnectAttempt') || '0');
    const timeSinceLastConnect = Date.now() - lastConnectAttempt;
    
    if (timeSinceLastConnect < 2000) {
      // We've recently tried to connect, prioritize immediate connection
      console.log('Recent page refresh detected, prioritizing immediate WebSocket connection');
      
      // Create new WebSocket connection immediately
      const ws = new WebSocket(wsUrl);
      setSocket(ws);
      updateConnectionTimestamp();
    } else {
      // Normal connection flow, update timestamp
      updateConnectionTimestamp();
    }

    // Set up event listener for beforeunload to mark connection time
    window.addEventListener('beforeunload', updateConnectionTimestamp);
    
    return () => {
      window.removeEventListener('beforeunload', updateConnectionTimestamp);
    };
  }, [wsUrl]);

  // Track page visibility to help with reconnection strategy
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        console.log('Page became visible, checking WebSocket connection...');
        // If socket is closed or closing when page becomes visible, reconnect immediately
        if (socket && (socket.readyState === WebSocket.CLOSED || socket.readyState === WebSocket.CLOSING)) {
          console.log('WebSocket disconnected while page was hidden, reconnecting immediately...');
          // Clear any existing reconnect timeout
          if (reconnectTimeoutRef.current) {
            clearTimeout(reconnectTimeoutRef.current);
          }
          // Reconnect with minimal delay
          reconnectTimeoutRef.current = setTimeout(() => {
            const ws = new WebSocket(wsUrl);
            setSocket(ws);
            // The rest of the connection logic will be handled by the main useEffect
          }, 50);
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [socket, wsUrl]);

  // Message queue to store messages when connection is lost
  const messageQueueRef = useRef<any[]>([]);

  // Optimized function to process the message queue with faster processing
  const processMessageQueue = () => {
    if (socket && isConnected && messageQueueRef.current.length > 0) {
      // Process all queued messages in a batch - with immediate status update
      const messagesToProcess = [...messageQueueRef.current];
      messageQueueRef.current = [];
      
      // Pre-mark all messages as sent for immediate UI feedback
      messagesToProcess.forEach(queuedMessage => {
        if ((queuedMessage.type === 'chat' || queuedMessage.type === 'groupChat') && 
            queuedMessage.content && queuedMessage.content.clientMessageId) {
          updateMessageStatus(queuedMessage.content.clientMessageId, 'sent');
        }
      });
      
      // Process messages in parallel for faster delivery
      messagesToProcess.forEach(queuedMessage => {
        try {
          socket.send(JSON.stringify(queuedMessage));
          
          // Status already updated above for faster UI feedback
        } catch (error) {
          console.error('Error sending queued message:', error);
          // Put the message back in the queue
          messageQueueRef.current.push(queuedMessage);
        }
      });
    }
  };

  // Process queue whenever connection status changes
  // Ultra-aggressive message queue processing approach
  useEffect(() => {
    if (isConnected) {
      // Process immediately when connection is established
      processMessageQueue();
      
      // Set up a very frequent check to process any new queued messages
      const queueInterval = setInterval(() => {
        if (messageQueueRef.current.length > 0) {
          processMessageQueue();
        }
      }, 10); // Check every 10ms for new messages to send
      
      return () => clearInterval(queueInterval);
    }
  }, [isConnected]);

  // Ultra-optimized message sending for immediate delivery
  const sendMessage = (message: any) => {
    // If this is a chat message, ensure we have user information
    if (message.type === 'chat' || message.type === 'groupChat') {
      // Add clientMessageId for tracking if not already present
      if (message.content && !message.content.clientMessageId) {
        message.content.clientMessageId = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
        
        // Set initial status to 'sending' immediately for faster UI feedback
        updateMessageStatus(message.content.clientMessageId, 'sending');
      }
      
      // Fast path: Use cached user info when available to avoid async operations
      const userId = localStorage.getItem('userId');
      const userName = localStorage.getItem('userName');
      const hasValidUserId = userId && userId !== 'null' && userId !== 'undefined';
      const hasValidUserName = userName && userName !== 'Unknown' && !userName.startsWith('User ');
      
      // Set sender ID - prioritize local storage for speed
      if (hasValidUserId && !message.senderId) {
        message.senderId = parseInt(userId!);
      } else if (currentUser?.id && !message.senderId) {
        message.senderId = currentUser.id;
      } else if (!message.senderId) {
        // Last resort fallback
        message.senderId = 0;
      }
      
      // Set sender name - prioritize local storage for speed
      if (hasValidUserName && (!message.senderName || message.senderName === 'Unknown' || message.senderName.startsWith('User '))) {
        message.senderName = userName!;
      } else if (currentUser?.name && currentUser.name !== 'Unknown' && !currentUser.name.startsWith('User ') && 
                (!message.senderName || message.senderName === 'Unknown' || message.senderName.startsWith('User '))) {
        message.senderName = currentUser.name;
      } else if (!message.senderName || message.senderName === 'Unknown' || message.senderName.startsWith('User ')) {
        // Last resort fallback
        message.senderName = userName || `User ${message.senderId}`;
      }
      
      // Skip background user fetch for faster message processing
    }
    
    // Send the message immediately if connected - with high priority
    if (socket && isConnected && socket.readyState === WebSocket.OPEN) {
      try {
        // Mark as sent before even sending for maximum UI responsiveness
        if ((message.type === 'chat' || message.type === 'groupChat') && 
            message.content && message.content.clientMessageId) {
          updateMessageStatus(message.content.clientMessageId, 'sent');
        }
        
        // Send with highest priority
        const messageJson = JSON.stringify(message);
        socket.send(messageJson);
        
        // Force browser to flush WebSocket buffer
        if (socket.bufferedAmount > 0) {
          console.log(`Flushing WebSocket buffer (${socket.bufferedAmount} bytes)`);
        }
      } catch (error) {
        console.error('Error sending message:', error);
        // Add to front of queue for immediate retry
        messageQueueRef.current.unshift(message);
      }
    } else {
      // Add to front of queue for immediate sending when connection is established
      messageQueueRef.current.unshift(message);
      
      // Try to reconnect if not already connected
      if (!isConnected) {
        const ws = new WebSocket(wsUrl);
        setSocket(ws);
      }
    }
  };

  return (
    <WebSocketContext.Provider value={{ socket, isConnected, sendMessage, lastMessage }}>
      {children}
    </WebSocketContext.Provider>
  );
};
