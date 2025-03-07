"use client";

import { useEffect } from 'react';
import axios from 'axios';

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';

const OnlineStatusManager = () => {
  // Function to set user status to online via API
  const setUserOnlineStatus = async () => {
    try {
      console.log('Setting user online via API...');
      const response = await axios.post(`${BASE_URL}/api/user/online`, {}, {
        withCredentials: true,
        headers: {
          'Content-Type': 'application/json'
        }
      });
      console.log('User status set to online via API:', response.data);
    } catch (error) {
      console.error('Failed to set user online status:', error);
    }
  };

  useEffect(() => {
    // Set user online when component mounts
    setUserOnlineStatus();
    
    // Set up a beforeunload event to handle page refresh/close
    const handleBeforeUnload = () => {
      // We can't make async calls in beforeunload, so we use a synchronous request
      const blob = new Blob(["{}"], {type: "application/json"});
      navigator.sendBeacon(`${BASE_URL}/api/user/offline`, blob);
      console.log('Sent offline beacon');
    };
    
    // Set up a visibility change event to handle tab switching
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        setUserOnlineStatus();
      } else if (document.visibilityState === 'hidden') {
        // When tab becomes hidden, send offline status
        const blob = new Blob(["{}"], {type: "application/json"});
        navigator.sendBeacon(`${BASE_URL}/api/user/offline`, blob);
      }
    };
    
    window.addEventListener('beforeunload', handleBeforeUnload);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    
    // Set up a periodic ping to keep the user online
    const pingInterval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        setUserOnlineStatus();
      }
    }, 60000); // Every minute
    
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      clearInterval(pingInterval);
    };
  }, []);

  // This component doesn't render anything
  return null;
};

export default OnlineStatusManager;
