'use client';

import React from 'react';
import { useUnreadMessages } from '@/contexts/UnreadMessagesContext';

export default function UnreadMessagesBadge() {
  const { totalUnread, unreadMessages } = useUnreadMessages();
  
  console.log('Rendering UnreadMessagesBadge, totalUnread:', totalUnread);
  console.log('Unread messages state:', unreadMessages);

  if (totalUnread === 0) {
    return null;
  }

  return (
    <div 
      className="bg-red-500 text-white rounded-full w-4 h-4 flex items-center justify-center text-xs"
      title={`${totalUnread} unread messages`}
    >
      {totalUnread > 9 ? '9+' : totalUnread}
    </div>
  );
}
