'use client';

import React, { createContext, useContext, useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';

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

export const WebSocketProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const router = useRouter();
  const [socket, setSocket] = useState<WebSocket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [lastMessage, setLastMessage] = useState<any>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout>();
  const heartbeatIntervalRef = useRef<NodeJS.Timeout>();
  const wsUrl = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:8080/ws';
  const [sessionTerminated, setSessionTerminated] = useState(false);
  const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';

  useEffect(() => {
    // Initialize WebSocket connection
    const connectWebSocket = () => {
      const ws = new WebSocket(wsUrl);

      ws.onopen = () => {
        console.log('WebSocket Connected');
        setIsConnected(true);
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

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          console.log('WebSocket message received:', data);
          
          // Handle session termination message
          if (data.type === 'session_terminated') {
            console.log('Session terminated from another device');
            setSessionTerminated(true);
            
            // Show alert to the user
            alert('Your session has been terminated because you logged in from another device');
            
            // Redirect to login page
            router.push('/login');
            
            // Close the WebSocket connection
            if (ws) {
              ws.close();
            }
            
            // Clear the session cookie
            document.cookie = 'session_id=; Path=/; Expires=Thu, 01 Jan 1970 00:00:01 GMT;';
          }
          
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
        setSocket(null);
        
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

        // Attempt to reconnect after 3 seconds
        reconnectTimeoutRef.current = setTimeout(() => {
          console.log('Attempting to reconnect WebSocket...');
          connectWebSocket();
        }, 3000);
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

  const sendMessage = (message: any) => {
    if (socket && isConnected) {
      socket.send(JSON.stringify(message));
    } else {
      console.error('Cannot send message, WebSocket is not connected');
    }
  };

  return (
    <WebSocketContext.Provider value={{ socket, isConnected, sendMessage, lastMessage }}>
      {children}
    </WebSocketContext.Provider>
  );
};
