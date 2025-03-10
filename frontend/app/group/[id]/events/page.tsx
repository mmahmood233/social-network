'use client';

import { useState, useEffect } from 'react';
import { Card, CardBody, Spinner, Button } from "@nextui-org/react";
import { ArrowLeftIcon } from "@heroicons/react/24/outline";
import { useRouter } from 'next/navigation';
import axios from 'axios';
import GroupEvents from '../../components/GroupEvents';
import React from 'react';
import toast from 'react-hot-toast';

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';

interface Group {
  id: number;
  title: string;
  description: string;
}

export default function GroupEventsPage({ params }: { params: { id: string } }) {
  const router = useRouter();
  const [group, setGroup] = useState<Group | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [socket, setSocket] = useState<WebSocket | null>(null);
  const [isConnected, setIsConnected] = useState(false);

  // Add debugging for params
  console.log('Events page params:', params);
  
  // Ensure we have a valid groupId
  const groupId = params && params.id ? parseInt(params.id) : NaN;
  console.log('Parsed groupId:', groupId);

  // Initialize WebSocket connection
  useEffect(() => {
    if (isNaN(groupId)) return;
    
    // Initialize WebSocket connection
    const wsUrl = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:8080/ws/chat';
    const ws = new WebSocket(wsUrl);
    
    ws.onopen = () => {
      console.log('WebSocket Connected');
      setIsConnected(true);
      
      // Subscribe to the group
      ws.send(JSON.stringify({
        type: 'groupSubscribe',
        content: {
          groupId: groupId
        }
      }));
    };

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      console.log('WebSocket message received:', data);
      
      // Handle different event types
      if (data.type === 'groupEvent' && data.content.eventType === 'groupDeleted' && data.content.groupId === groupId) {
        console.log('Group deleted event received');
        // Use toast instead of alert to avoid blocking UI
        toast.error('This group has been deleted by the creator');
        // Redirect to groups page
        router.push('/group');
      } 
      
      // Handle member kicked event
      if (data.type === 'groupEvent' && data.content.eventType === 'memberKicked') {
        console.log('Member kicked event received:', data);
        
        const kickedUserId = parseInt(data.content.userId);
        const currentUserId = localStorage.getItem('userId');
        const isCurrentUserKicked = currentUserId && parseInt(currentUserId) === kickedUserId;
        
        // If the current user is the one who was kicked
        if (isCurrentUserKicked && data.content.groupId === groupId) {
          console.log('Current user was kicked from this group');
          // Use toast instead of alert to avoid blocking UI
          toast.error(`You have been kicked from the group "${data.content.groupTitle}"`);
          
          // Dispatch a custom event to notify the main group page to show the access denied modal
          const kickEvent = new CustomEvent('userKickedFromGroup', {
            detail: {
              groupId: data.content.groupId,
              groupTitle: data.content.groupTitle
            }
          });
          window.dispatchEvent(kickEvent);
          
          // Don't redirect immediately to allow the user to see the modal
          setTimeout(() => {
            router.push('/group');
          }, 500);
        }
      }
      
      // Handle member left event
      else if (data.type === 'groupEvent' && data.content.eventType === 'memberLeft') {
        console.log('Member left event received:', data.content);
        const { groupId: eventGroupId, userId, userNickname } = data.content;
        
        // Check if this event is for the current group
        if (parseInt(eventGroupId) === groupId) {
          // Get current user ID from localStorage (set during login)
          const currentUserId = localStorage.getItem('userId');
          const parsedCurrentUserId = currentUserId ? parseInt(currentUserId) : null;
          
          console.log('Current user ID:', parsedCurrentUserId, 'Left user ID:', userId);
          
          // If the current user is the one who left, redirect to groups page
          if (parsedCurrentUserId && parsedCurrentUserId === userId) {
            console.log('Current user left the group, redirecting to groups page');
            toast.success('You have left the group successfully');
            // Add a query parameter to trigger a refresh when redirecting
            router.push('/group?refresh=true');
          } else {
            // Otherwise just refresh the group data to update member count
            console.log('Another user left the group, refreshing data');
            toast.success(`${userNickname} has left the group`);
            fetchGroup();
            // Trigger a refresh of the events component
            setRefreshTrigger(prev => prev + 1);
          }
        }
      }
      else if (data.type === 'eventCreated' || data.type === 'eventResponse') {
        // Trigger a refresh of the events component
        setRefreshTrigger(prev => prev + 1);
      }
    };

    ws.onerror = (error) => {
      console.error('WebSocket error:', error);
      setIsConnected(false);
    };

    ws.onclose = () => {
      console.log('WebSocket disconnected');
      setIsConnected(false);
    };

    setSocket(ws);

    // Send a heartbeat every 30 seconds to keep the connection alive
    const heartbeatInterval = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'heartbeat' }));
      }
    }, 30000);

    return () => {
      clearInterval(heartbeatInterval);
      if (ws.readyState === WebSocket.OPEN) {
        ws.close();
      }
    };
  }, [groupId]);

  useEffect(() => {
    if (isNaN(groupId)) {
      console.error('Invalid group ID in params:', params);
      setError('Invalid group ID');
      setLoading(false);
      return;
    }

    fetchGroup();
  }, [groupId]);

  const fetchGroup = async () => {
    try {
      setLoading(true);
      console.log(`Fetching group with ID: ${groupId}`);
      
      const response = await axios.get(`${BASE_URL}/api/groups/${groupId}`, {
        withCredentials: true
      });

      console.log('Group API response:', response.data);
      
      if (response.data.success) {
        setGroup(response.data.group);
      } else {
        console.error('API returned error:', response.data.error);
        setError(response.data.error || 'Failed to fetch group');
      }
    } catch (err) {
      console.error('Error fetching group:', err);
      setError('Failed to fetch group details. Please try again.');
      
      // Fallback: If we can't get the group details, at least show the events
      // This ensures users can still see events even if group details fail to load
    } finally {
      setLoading(false);
    }
  };

  const handleRefresh = () => {
    setRefreshTrigger(prev => prev + 1);
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-screen">
        <Spinner size="lg" />
      </div>
    );
  }

  // Even if we have an error fetching group details, we can still show events
  return (
    <div className="p-4">
      <Button 
        variant="light" 
        startContent={<ArrowLeftIcon className="h-4 w-4" />}
        onPress={() => router.push('/group')}
        className="mb-4"
      >
        Back to Groups
      </Button>
      
      {error && (
        <Card className="mb-4">
          <CardBody>
            <p className="text-danger">{error}</p>
            <p className="text-sm mt-2">Showing events for this group anyway.</p>
          </CardBody>
        </Card>
      )}
      
      {group ? (
        <>
          <h1 className="text-2xl font-bold mb-4">{group.title} - Events</h1>
          <p className="text-gray-600 mb-6">{group.description}</p>
        </>
      ) : (
        <h1 className="text-2xl font-bold mb-4">Group Events</h1>
      )}
      
      <div className="mb-6">
        <Button 
          color="primary" 
          onPress={handleRefresh}
          className="mb-4"
        >
          Refresh Events
        </Button>
        <GroupEvents groupId={groupId} refreshTrigger={refreshTrigger} socket={socket} />
      </div>
    </div>
  );
}
