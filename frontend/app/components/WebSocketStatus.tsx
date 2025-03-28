'use client';

import React, { useEffect, useState } from 'react';
import { useWebSocket } from '@/contexts/WebSocketContext';
import { Tooltip } from '@nextui-org/tooltip';

const WebSocketStatus = () => {
  const { isConnected } = useWebSocket();
  const [lastConnectedTime, setLastConnectedTime] = useState<Date | null>(null);
  const [showStatus, setShowStatus] = useState(true);

  useEffect(() => {
    if (isConnected) {
      setLastConnectedTime(new Date());
    }
  }, [isConnected]);

  // Format the last connected time
  const getLastConnectedText = () => {
    if (!lastConnectedTime) return 'Never connected';
    
    const now = new Date();
    const diffMs = now.getTime() - lastConnectedTime.getTime();
    const diffSecs = Math.floor(diffMs / 1000);
    
    if (diffSecs < 60) {
      return `Connected ${diffSecs} seconds ago`;
    } else if (diffSecs < 3600) {
      const mins = Math.floor(diffSecs / 60);
      return `Connected ${mins} minute${mins > 1 ? 's' : ''} ago`;
    } else {
      const hours = Math.floor(diffSecs / 3600);
      return `Connected ${hours} hour${hours > 1 ? 's' : ''} ago`;
    }
  };

  return (
    <div className={`fixed bottom-4 right-4 z-50 transition-opacity duration-300 ${showStatus ? 'opacity-100' : 'opacity-0'}`}
         onMouseEnter={() => setShowStatus(true)}
         onMouseLeave={() => setTimeout(() => setShowStatus(false), 3000)}>
      <Tooltip content={getLastConnectedText()} placement="top">
        <div className="flex items-center gap-2 bg-gray-800 text-white px-3 py-2 rounded-full shadow-lg cursor-pointer">
          <div className={`w-3 h-3 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'}`}></div>
          <span className="text-sm font-medium">
            {isConnected ? 'WebSocket Connected' : 'WebSocket Disconnected'}
          </span>
        </div>
      </Tooltip>
    </div>
  );
};

export default WebSocketStatus;
