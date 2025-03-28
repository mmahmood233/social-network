'use client';

import React, { useState, useEffect } from 'react';
import { Button, CardBody, CardHeader, Modal, ModalContent, ModalHeader, ModalBody } from "@nextui-org/react";
import { Card } from "@nextui-org/card";
import { Chip } from "@nextui-org/chip";
import { Separator } from "@radix-ui/react-separator";
import axios from 'axios';
import { CalendarIcon, UserGroupIcon, CheckIcon, XMarkIcon } from '@heroicons/react/24/outline';
import EventDetails from './EventDetails';

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';

interface Event {
    eventId: number;
    title: string;
    description: string;
    eventDate: string;
    createdAt: string;
    creatorName: string;
    goingCount: number;
    notGoingCount: number;
    userResponse: string | null;
}

interface GroupEventsProps {
    groupId: number;
    refreshTrigger: number;
    currentUserId: number;
    socket?: WebSocket | null;
}

export default function GroupEvents({ groupId, refreshTrigger, currentUserId, socket }: GroupEventsProps) {
    const [events, setEvents] = useState<Event[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [selectedEvent, setSelectedEvent] = useState<number | null>(null);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [updatingEventId, setUpdatingEventId] = useState<number | null>(null);

    const fetchEvents = async (retryCount = 0) => {
        if (!groupId) return;
        
        try {
            if (retryCount === 0) {
                setLoading(true);
            }
            
            console.log(`Fetching events for group ${groupId}`);
            const response = await axios.get(`${BASE_URL}/api/group/events`, {
                params: { groupId },
                withCredentials: true
            });

            if (response.data.success) {
                // Check if we actually got events back
                if (response.data.events && Array.isArray(response.data.events)) {
                    console.log(`Received ${response.data.events.length} events for group ${groupId}`);
                    setEvents(response.data.events);
                } else {
                    console.warn('Received success response but no events array');
                    setEvents([]);
                }
                setError(''); // Clear any previous errors
            } else {
                // If we get an error response but not unauthorized
                if (retryCount < 3) {
                    console.log(`Retrying events fetch (${retryCount + 1}/3)...`);
                    setTimeout(() => fetchEvents(retryCount + 1), 1000);
                    return;
                } else {
                    setError(response.data.error || 'Failed to fetch events');
                    setEvents([]);
                }
            }
        } catch (err: any) {
            console.error('Error fetching events:', err);
            
            // Check if it's an unauthorized error
            if (err.response && (err.response.status === 401 || err.response.status === 403)) {
                if (retryCount < 3) {
                    console.log(`Authentication error, retrying events fetch (${retryCount + 1}/3)...`);
                    // Wait a bit longer for auth issues
                    setTimeout(() => fetchEvents(retryCount + 1), 2000);
                    return;
                }
                // After retries, show a more helpful message
                setError('Session expired. Please refresh the page.');
            } else {
                if (retryCount < 3) {
                    console.log(`Network error, retrying events fetch (${retryCount + 1}/3)...`);
                    setTimeout(() => fetchEvents(retryCount + 1), 1500);
                    return;
                }
                setError('Failed to fetch events. Please try again.');
            }
            
            setEvents([]);
        } finally {
            if (retryCount === 0 || retryCount >= 3) {
                setLoading(false);
            }
        }
    };

    useEffect(() => {
        if (groupId) {
            fetchEvents();
        }
    }, [groupId, refreshTrigger, socket]);

    useEffect(() => {
        if (groupId) {
            // Set up a periodic refresh every 30 seconds
            const refreshInterval = setInterval(() => {
                if (!loading) { // Only refresh if we're not already loading
                    console.log('Performing periodic events refresh');
                    fetchEvents();
                }
            }, 30000);
            
            // Also refresh immediately when the component mounts
            fetchEvents();
            
            return () => clearInterval(refreshInterval);
        }
    }, [groupId]);

    // Add a function to subscribe to group events via WebSocket
    useEffect(() => {
        if (socket && socket.readyState === WebSocket.OPEN && groupId) {
            console.log(`Subscribing to group ${groupId} events via WebSocket`);
            // Subscribe to group events
            const subscribeMsg = {
                type: 'groupSubscribe',
                content: {
                    groupId: groupId
                }
            };
            socket.send(JSON.stringify(subscribeMsg));
        }
    }, [socket, groupId]);

    // Handle WebSocket messages for real-time updates
    useEffect(() => {
        if (!socket) return;

        const handleWebSocketMessage = (event: MessageEvent) => {
            try {
                const data = JSON.parse(event.data);
                console.log('WebSocket message in GroupEvents:', data);
                
                // Handle group events
                if (data.type === 'groupEvent') {
                    const { eventType, groupId: eventGroupId } = data.content;
                    
                    // Only process events for the current group
                    if (parseInt(eventGroupId) !== groupId) {
                        console.log('Ignoring event for different group', eventGroupId, 'current:', groupId);
                        return;
                    }
                    
                    console.log('Processing group event:', eventType, 'for group:', groupId);
                    
                    switch (eventType) {
                        case 'newEvent':
                            // Add the new event to the list
                            const newEvent = data.content.event;
                            setEvents(prevEvents => {
                                // Check if event already exists
                                const exists = prevEvents.some(e => e.eventId === newEvent.eventId);
                                if (exists) return prevEvents;
                                
                                return [...prevEvents, newEvent];
                            });
                            break;
                            
                        case 'eventResponse':
                            // Update event response counts and status
                            const { eventId, status, userId } = data.content;
                            console.log('Received eventResponse WebSocket message:', data.content);
                            
                            // Only update if it's not the current user (we already updated locally)
                            if (userId !== currentUserId) {
                                setEvents(prevEvents => prevEvents.map(event => {
                                    if (event.eventId === eventId) {
                                        // Get the current counts
                                        let updatedGoingCount = event.goingCount;
                                        let updatedNotGoingCount = event.notGoingCount;
                                        
                                        // For a more accurate update, use the counts provided by the server if available
                                        if (data.content.goingCount !== undefined && data.content.notGoingCount !== undefined) {
                                            console.log(`Using server counts: going=${data.content.goingCount}, not_going=${data.content.notGoingCount}`);
                                            return {
                                                ...event,
                                                goingCount: data.content.goingCount,
                                                notGoingCount: data.content.notGoingCount
                                            };
                                        }
                                        
                                        // If server doesn't provide counts, calculate them
                                        // If status is 'none', the user removed their response
                                        if (status === 'none') {
                                            // Find which response was removed and decrement the count
                                            // We don't have previousStatus in the message, so we need to guess
                                            // This is not ideal but it's a fallback
                                            if (updatedGoingCount > 0) {
                                                updatedGoingCount--;
                                            } else if (updatedNotGoingCount > 0) {
                                                updatedNotGoingCount--;
                                            }
                                        } else {
                                            // For new responses or changed responses
                                            if (status === 'going') {
                                                updatedGoingCount++;
                                            } else if (status === 'not_going') {
                                                updatedNotGoingCount++;
                                            }
                                        }
                                        
                                        return {
                                            ...event,
                                            goingCount: updatedGoingCount,
                                            notGoingCount: updatedNotGoingCount
                                        };
                                    }
                                    return event;
                                }));
                            }
                            break;
                            
                        case 'memberLeft':
                            // If the current user left, we don't need to do anything here
                            // as the parent component will handle the redirect
                            // For other users, we'll just refresh the events to get updated data
                            const { userId: leftUserId } = data.content;
                            
                            if (leftUserId !== currentUserId) {
                                console.log('Another member left, refreshing events');
                                fetchEvents();
                            } else {
                                console.log('Current user left, parent component will handle redirect');
                            }
                            break;
                        case 'memberKicked':
                            const kickedUserId = data.content.userId;
                            const isCurrentUserKicked = currentUserId === kickedUserId;
                            
                            // If the current user is the one who was kicked from this group
                            if (isCurrentUserKicked && data.content.groupId === groupId) {
                                console.log('Current user was kicked from this group in GroupEvents');
                                // The redirect will be handled by the parent component
                            }
                            break;
                    }
                }
            } catch (error) {
                console.error('Error processing WebSocket message:', error);
            }
        };

        socket.addEventListener('message', handleWebSocketMessage);
        
        return () => {
            socket.removeEventListener('message', handleWebSocketMessage);
        };
    }, [socket, groupId, currentUserId]);

    const handleResponse = async (eventId: number, status: string) => {
        try {
            // Find the current event
            const currentEvent = events.find(e => e.eventId === eventId);
            if (!currentEvent) return;
            
            // The backend handles toggling internally - we just need to send the status
            // If the user clicks the same response again, the backend will remove it
            
            setUpdatingEventId(eventId);
            const response = await axios.post(`${BASE_URL}/api/group/events/respond`, {
                eventId,
                groupId,
                status
            }, {
                withCredentials: true
            });

            if (response.data.success) {
                // Immediately update the local state to reflect the change
                setEvents(prevEvents => prevEvents.map(event => {
                    if (event.eventId === eventId) {
                        // Update counts based on previous response and new response
                        let updatedGoingCount = event.goingCount;
                        let updatedNotGoingCount = event.notGoingCount;
                        
                        // If user had a previous response, decrement that count
                        if (event.userResponse === 'going') {
                            updatedGoingCount--;
                        } else if (event.userResponse === 'not_going') {
                            updatedNotGoingCount--;
                        }
                        
                        // If clicking the same button again, remove the response
                        const newStatus = event.userResponse === status ? null : status;
                        
                        // Increment the count for the new response (only if it's not being removed)
                        if (newStatus === 'going') {
                            updatedGoingCount++;
                        } else if (newStatus === 'not_going') {
                            updatedNotGoingCount++;
                        }
                        
                        return {
                            ...event,
                            userResponse: newStatus,
                            goingCount: updatedGoingCount,
                            notGoingCount: updatedNotGoingCount
                        };
                    }
                    return event;
                }));
                
                // The WebSocket will handle updates for other users
            } else {
                setError('Failed to update response');
            }
        } catch (err) {
            setError('Failed to update response');
            console.error('Error updating response:', err);
        } finally {
            setUpdatingEventId(null);
        }
    };

    const handleGoingClick = (eventId: number, e: any) => {
        // Stop the event from bubbling up
        if (e && e.preventDefault) {
            e.preventDefault();
            if (typeof e.stopPropagation === 'function') {
                e.stopPropagation();
            }
        }
        handleResponse(eventId, 'going');
        return false;
    };

    const handleNotGoingClick = (eventId: number, e: any) => {
        // Stop the event from bubbling up
        if (e && e.preventDefault) {
            e.preventDefault();
            if (typeof e.stopPropagation === 'function') {
                e.stopPropagation();
            }
        }
        handleResponse(eventId, 'not_going');
        return false;
    };

    const handleEventClick = (eventId: number) => {
        setSelectedEvent(eventId);
        setIsModalOpen(true);
    };

    const closeModal = () => {
        setIsModalOpen(false);
        // Refresh events when modal is closed to get updated responses
        fetchEvents();
    };

    if (loading) {
        return <div className="text-gray-500 p-4 flex items-center gap-2">
            <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-gray-900"></div>
            Loading events...
        </div>;
    }

    if (error) {
        // Show error but also add a retry button
        return (
            <div className="p-4">
                <p className="text-red-500 mb-2">{error}</p>
                <Button 
                    size="sm" 
                    color="primary" 
                    onPress={() => {
                        setError('');
                        fetchEvents();
                    }}
                >
                    Retry
                </Button>
            </div>
        );
    }

    if (!events || events.length === 0) {
        return <div className="text-gray-500 p-4">
            <p>No events scheduled</p>
        </div>;
    }

    return (
        <div className="space-y-4">
            {events.map((event) => (
                <Card 
                    key={event.eventId} 
                    className="w-full cursor-pointer hover:shadow-md transition-shadow" 
                    isPressable
                    onPress={() => handleEventClick(event.eventId)}
                >
                    <CardHeader className="flex justify-between items-center">
                        <div>
                            <h3 className="text-lg font-semibold">{event.title}</h3>
                            <p className="text-sm text-gray-500">Created by {event.creatorName}</p>
                        </div>
                        <div className="flex items-center space-x-2">
                            <Chip
                                startContent={<CalendarIcon className="w-4 h-4" />}
                                variant="flat"
                                color="primary"
                            >
                                {new Date(event.eventDate).toLocaleString()}
                            </Chip>
                        </div>
                    </CardHeader>
                    <Separator />
                    <CardBody>
                        <p className="mb-4">{event.description}</p>
                        <div className="flex items-center justify-between">
                            <div className="flex space-x-4">
                                <div className="flex items-center space-x-2">
                                    <UserGroupIcon className="w-5 h-5 text-green-500" />
                                    <span>{event.goingCount} going</span>
                                </div>
                                <div className="flex items-center space-x-2">
                                    <XMarkIcon className="w-5 h-5 text-red-500" />
                                    <span>{event.notGoingCount} not going</span>
                                </div>
                            </div>
                            <div className="flex gap-1 mt-2">
                                <Button
                                    size="sm"
                                    color={event.userResponse === 'going' ? 'success' : 'default'}
                                    variant={event.userResponse === 'going' ? 'solid' : 'light'}
                                    startContent={<CheckIcon className="h-4 w-4" />}
                                    onPress={(e) => handleGoingClick(event.eventId, e)}
                                    isLoading={updatingEventId === event.eventId}
                                    isDisabled={updatingEventId !== null}
                                >
                                    {event.goingCount > 0 && `${event.goingCount} `}Going
                                </Button>
                                <Button
                                    size="sm"
                                    color={event.userResponse === 'not_going' ? 'danger' : 'default'}
                                    variant={event.userResponse === 'not_going' ? 'solid' : 'light'}
                                    startContent={<XMarkIcon className="h-4 w-4" />}
                                    onPress={(e) => handleNotGoingClick(event.eventId, e)}
                                    isLoading={updatingEventId === event.eventId}
                                    isDisabled={updatingEventId !== null}
                                >
                                    {event.notGoingCount > 0 && `${event.notGoingCount} `}Not Going
                                </Button>
                            </div>
                        </div>
                    </CardBody>
                </Card>
            ))}
        </div>
    );
}