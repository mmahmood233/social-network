'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Search, MessageCircle, User, Users } from 'lucide-react';
import UnreadMessagesBadge from './UnreadMessagesBadge';
import LogoutButton from './LogoutButton';
import GlobalNotifications from './GlobalNotifications';

export default function Navigation() {
  const pathname = usePathname();
  
  const isActive = (path: string) => {
    return pathname === path || pathname?.startsWith(path + '/');
  };
  
  return (
    <div className="fixed bottom-0 left-0 right-0 bg-background border-t border-border p-2 flex justify-around items-center md:top-0 md:bottom-auto md:flex-col md:w-16 md:h-screen md:border-r md:border-t-0 z-10">
      <Link href="/home" className={`p-2 rounded-full ${isActive('/home') ? 'bg-primary text-primary-foreground' : 'hover:bg-accent'}`}>
        <Home className="h-6 w-6" />
      </Link>
      
      <Link href="/search" className={`p-2 rounded-full ${isActive('/search') ? 'bg-primary text-primary-foreground' : 'hover:bg-accent'}`}>
        <Search className="h-6 w-6" />
      </Link>
      
      <Link href="/chat" className={`p-2 rounded-full relative ${isActive('/chat') ? 'bg-primary text-primary-foreground' : 'hover:bg-accent'}`}>
        <MessageCircle className="h-6 w-6" />
        <div className="absolute -top-1 -right-1">
          <UnreadMessagesBadge />
        </div>
      </Link>
      
      <Link href="/group" className={`p-2 rounded-full ${isActive('/group') ? 'bg-primary text-primary-foreground' : 'hover:bg-accent'}`}>
        <Users className="h-6 w-6" />
      </Link>
      
      <div className="p-2 rounded-full relative">
        <GlobalNotifications />
      </div>
      
      <Link href="/profile" className={`p-2 rounded-full ${isActive('/profile') ? 'bg-primary text-primary-foreground' : 'hover:bg-accent'}`}>
        <User className="h-6 w-6" />
      </Link>
      
      <div className="mt-auto hidden md:block">
        <LogoutButton />
      </div>
    </div>
  );
}
