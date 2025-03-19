'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

type UnreadMessagesState = {
  [userId: number]: number;
};

interface UnreadMessagesContextType {
  unreadMessages: UnreadMessagesState;
  totalUnread: number;
  addUnreadMessage: (userId: number) => void;
  clearUnreadMessages: (userId: number) => void;
  isInChatWithUser: (userId: number) => boolean;
}

const UnreadMessagesContext = createContext<UnreadMessagesContextType>({
  unreadMessages: {},
  totalUnread: 0,
  addUnreadMessage: () => {},
  clearUnreadMessages: () => {},
  isInChatWithUser: () => false,
});

export const useUnreadMessages = () => useContext(UnreadMessagesContext);

export const UnreadMessagesProvider = ({ children }: { children: React.ReactNode }) => {
  const [unreadMessages, setUnreadMessages] = useState<UnreadMessagesState>({});
  const [totalUnread, setTotalUnread] = useState(0);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const processedMessageIds = useRef<Set<string>>(new Set());

  // Load unread messages from localStorage on initial render
  useEffect(() => {
    const storedUnreadMessages = localStorage.getItem('unreadMessages');
    if (storedUnreadMessages) {
      try {
        const parsedMessages = JSON.parse(storedUnreadMessages) as UnreadMessagesState;
        setUnreadMessages(parsedMessages);
        setTotalUnread(
          Object.values(parsedMessages).reduce((sum: number, count: number) => sum + count, 0)
        );
      } catch (error) {
        console.error('Error parsing unread messages from localStorage:', error);
      }
    }
  }, []);

  // Save unread messages to localStorage whenever they change
  useEffect(() => {
    localStorage.setItem('unreadMessages', JSON.stringify(unreadMessages));
    const total = Object.values(unreadMessages).reduce(
      (sum: number, count: number) => sum + (count as number), 0
    );
    setTotalUnread(total);
  }, [unreadMessages]);

  // Check if user is currently in a chat with a specific user
  const isInChatWithUser = useCallback((userId: number): boolean => {
    // Only consider the user in chat if they're on the chat page
    // and the userId in the URL matches
    if (pathname !== '/chat') return false;
    
    // Check URL params for the selected user
    const selectedUserId = searchParams.get('userId');
    console.log('Checking if in chat with user:', userId, 'Selected user:', selectedUserId);
    
    // If no user is selected in the URL, they're not in chat with anyone
    if (!selectedUserId) return false;
    
    return selectedUserId === userId.toString();
  }, [pathname, searchParams]);

  // Add an unread message for a specific user
  const addUnreadMessage = useCallback((userId: number) => {
    console.log('Attempting to add unread message for user', userId);
    
    // Don't increment if we're currently chatting with this user
    const inChat = isInChatWithUser(userId);
    console.log('Is user in chat?', inChat);
    
    if (inChat) {
      console.log('Not incrementing unread for user', userId, 'because user is in chat');
      return;
    }

    // Simple debounce to prevent rapid increments
    const now = Date.now();
    const lastMessageKey = `last_message_${userId}`;
    const lastMessageTime = parseInt(sessionStorage.getItem(lastMessageKey) || '0');
    
    // Only count a new message if it's been at least 500ms since the last one
    if (now - lastMessageTime < 500) {
      console.log('Debouncing message from user', userId, 'too soon after last one');
      return;
    }
    
    // Update the last message time
    sessionStorage.setItem(lastMessageKey, now.toString());
    
    console.log('Adding unread message for user', userId);
    setUnreadMessages((prev) => {
      const newCount = (prev[userId] || 0) + 1;
      console.log('New unread count for user', userId, ':', newCount);
      return {
        ...prev,
        [userId]: newCount,
      };
    });
  }, [isInChatWithUser]);

  // Clear unread messages for a specific user
  const clearUnreadMessages = useCallback((userId: number) => {
    setUnreadMessages((prev) => {
      const newState = { ...prev };
      delete newState[userId];
      return newState;
    });
  }, []);

  return (
    <UnreadMessagesContext.Provider
      value={{
        unreadMessages,
        totalUnread,
        addUnreadMessage,
        clearUnreadMessages,
        isInChatWithUser,
      }}
    >
      {children}
    </UnreadMessagesContext.Provider>
  );
};
