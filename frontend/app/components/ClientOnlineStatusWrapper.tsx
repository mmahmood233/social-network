"use client";

import dynamic from 'next/dynamic';

// Import OnlineStatusManager with dynamic import to avoid SSR issues
const OnlineStatusManager = dynamic(() => import('./OnlineStatusManager'), { ssr: false });

export default function ClientOnlineStatusWrapper() {
  return <OnlineStatusManager />;
}
