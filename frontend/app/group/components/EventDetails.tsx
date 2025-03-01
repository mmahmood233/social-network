'use client';

import { useState, useEffect } from 'react';
import { Card, CardBody, CardHeader, CardFooter, Divider, Button, Chip, Spinner } from "@nextui-org/react";
import { CalendarIcon, UserGroupIcon, CheckIcon, XMarkIcon, ClockIcon, UserIcon } from '@heroicons/react/24/outline';
import axios from 'axios';
import toast from 'react-hot-toast';

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';

interface EventDetailsProps {
  eventId: number;
  groupId: number;
  socket?: WebSocket | null;
}

interface EventDetail {
  eventId: number;
  title: string;
  description: string;
  eventDate: string;
  createdAt: string;
  creatorName: string;
  creatorId: number;
  goingCount: number;
  notGoingCount: number;
  userResponse: string;
  attendees: Array<{
    userId: number;
    nickname: string;
    avatar?: string;
    response: string;
  }>;
}

export default function EventDetails({ eventId, groupId, socket }: EventDetailsProps) {
  const [event, setEvent] = useState<EventDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [responding, setResponding] = useState(false);

  useEffect(() => {
    fetchEventDetails();
  }, [eventId, groupId]);

  // Handle WebSocket messages for real-time updates
  useEffect(() => {
    if (!socket) return;

    const handleWebSocketMessage = (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data);
        
        // Only process groupEvent messages
        if (data.type !== 'groupEvent') return;
        
        const { eventType, groupId: eventGroupId } = data.content;
        
        // Only process events for the current group
        if (eventGroupId !== groupId) return;
        
        // Only process events related to the current event
        if (data.content.eventId !== eventId) return;
        
        console.log('Event detail WebSocket message received:', data);
        
        switch (eventType) {
          case 'eventResponse':
            // Update event response counts and status
            fetchEventDetails(); // Refresh event details to get updated attendees list
            break;
        }
      } catch (error) {
        console.error('Error processing WebSocket message:', error);
      }
    };

    socket.addEventListener('message', handleWebSocketMessage);
    
    return () => {
      socket.removeEventListener('message', handleWebSocketMessage);
    };
  }, [socket, groupId, eventId]);

  const fetchEventDetails = async () => {
    if (!eventId || !groupId) return;
    
    try {
      setLoading(true);
      const response = await axios.get(`${BASE_URL}/api/group/events/${eventId}`, {
        params: { groupId },
        withCredentials: true
      });

      if (response.data.success) {
        setEvent(response.data.event);
      } else {
        setError(response.data.error || 'Failed to fetch event details');
      }
    } catch (err) {
      console.error('Error fetching event details:', err);
      setError('Failed to fetch event details');
    } finally {
      setLoading(false);
    }
  };

  const handleResponse = async (status: 'going' | 'not_going') => {
    if (!event) return;
    
    try {
      setResponding(true);
      const response = await axios.post(`${BASE_URL}/api/group/events/respond`, {
        eventId,
        groupId,
        status
      }, {
        withCredentials: true
      });

      if (response.data.success) {
        // If the status is 'none', it means the response was removed (toggled off)
        if (response.data.status === 'none' || (event.userResponse === status)) {
          toast.success(`Response removed`);
        } else {
          toast.success(`You are ${status === 'going' ? 'attending' : 'not attending'} this event`);
        }
        fetchEventDetails(); // Refresh event details
      } else {
        toast.error(response.data.error || 'Failed to update response');
      }
    } catch (err) {
      console.error('Error updating response:', err);
      toast.error('Failed to update response');
    } finally {
      setResponding(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center p-8">
        <Spinner size="lg" />
      </div>
    );
  }

  if (error) {
    return (
      <Card>
        <CardBody>
          <p className="text-danger">{error}</p>
        </CardBody>
      </Card>
    );
  }

  if (!event) {
    return (
      <Card>
        <CardBody>
          <p>Event not found</p>
        </CardBody>
      </Card>
    );
  }

  const eventDate = new Date(event.eventDate);
  const isUpcoming = eventDate > new Date();

  return (
    <Card className="w-full">
      <CardHeader className="flex flex-col items-start gap-1 pb-0">
        <h2 className="text-xl font-bold">{event.title}</h2>
        <div className="flex items-center gap-2 text-gray-500">
          <UserIcon className="h-4 w-4" />
          <span>Created by {event.creatorName}</span>
        </div>
      </CardHeader>
      
      <Divider className="my-3" />
      
      <CardBody className="py-2">
        <div className="space-y-4">
          <p className="text-gray-700">{event.description}</p>
          
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <CalendarIcon className="h-5 w-5 text-primary" />
              <span className="font-medium">
                {eventDate.toLocaleDateString(undefined, { 
                  weekday: 'long', 
                  year: 'numeric', 
                  month: 'long', 
                  day: 'numeric' 
                })}
              </span>
            </div>
            
            <div className="flex items-center gap-2">
              <ClockIcon className="h-5 w-5 text-primary" />
              <span className="font-medium">
                {eventDate.toLocaleTimeString(undefined, { 
                  hour: '2-digit', 
                  minute: '2-digit' 
                })}
              </span>
            </div>
          </div>
          
          <div className="flex flex-wrap gap-3 mt-4">
            <Chip 
              color="success" 
              variant="flat" 
              startContent={<CheckIcon className="h-4 w-4" />}
            >
              {event.goingCount} Going
            </Chip>
            <Chip 
              color="danger" 
              variant="flat" 
              startContent={<XMarkIcon className="h-4 w-4" />}
            >
              {event.notGoingCount} Not Going
            </Chip>
          </div>
        </div>
      </CardBody>
      
      <Divider />
      
      <CardFooter className="flex justify-between">
        <div className="text-sm text-gray-500">
          {isUpcoming ? 'Upcoming event' : 'Past event'}
        </div>
        
        {isUpcoming && (
          <div className="flex gap-2">
            <Button
              color={event.userResponse === 'going' ? 'success' : 'default'}
              variant={event.userResponse === 'going' ? 'solid' : 'light'}
              startContent={<CheckIcon className="h-4 w-4" />}
              onPress={() => handleResponse('going')}
              isLoading={responding}
              isDisabled={responding}
            >
              {event.goingCount > 0 && `${event.goingCount} `}Going
            </Button>
            <Button
              color={event.userResponse === 'not_going' ? 'danger' : 'default'}
              variant={event.userResponse === 'not_going' ? 'solid' : 'light'}
              startContent={<XMarkIcon className="h-4 w-4" />}
              onPress={() => handleResponse('not_going')}
              isLoading={responding}
              isDisabled={responding}
            >
              {event.notGoingCount > 0 && `${event.notGoingCount} `}Not Going
            </Button>
          </div>
        )}
      </CardFooter>
    </Card>
  );
}
