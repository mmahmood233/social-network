'use client';

import React, { useState, useEffect } from 'react';
import { Button, Card, CardBody, CardHeader, Chip, Divider, Modal, ModalContent, ModalHeader, ModalBody } from "@nextui-org/react";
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
    userResponse: string;
}

interface GroupEventsProps {
    groupId: number;
    refreshTrigger: number;
    socket: WebSocket | null;
}

export default function GroupEvents({ groupId, refreshTrigger, socket }: GroupEventsProps) {
    const [events, setEvents] = useState<Event[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [selectedEvent, setSelectedEvent] = useState<number | null>(null);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [updatingEventId, setUpdatingEventId] = useState<number | null>(null);

    const fetchEvents = async () => {
        if (!groupId) return;
        
        try {
            setLoading(true);
            const response = await axios.get(`${BASE_URL}/api/group/events`, {
                params: { groupId },
                withCredentials: true
            });

            if (response.data.success) {
                setEvents(response.data.events || []);
            } else {
                setError(response.data.error || 'Failed to fetch events');
                setEvents([]);
            }
        } catch (err) {
            setError('Failed to fetch events');
            console.error('Error fetching events:', err);
            setEvents([]);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (groupId) {
            fetchEvents();
        }
    }, [groupId, refreshTrigger]);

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
                            const { eventId, status, goingCount, notGoingCount, userId } = data.content;
                            
                            setEvents(prevEvents => 
                                prevEvents.map(event => {
                                    if (event.eventId === eventId) {
                                        // Update the event with new counts
                                        return {
                                            ...event,
                                            goingCount,
                                            notGoingCount,
                                            // Only update userResponse if this is the current user's response
                                            userResponse: userId === parseInt(localStorage.getItem('userId') || '0') 
                                                ? status 
                                                : event.userResponse
                                        };
                                    }
                                    return event;
                                })
                            );
                            break;
                            
                        case 'memberLeft':
                            // If the current user left, we don't need to do anything here
                            // as the parent component will handle the redirect
                            // For other users, we'll just refresh the events to get updated data
                            const { userId: leftUserId } = data.content;
                            const currentUserId = parseInt(localStorage.getItem('userId') || '0');
                            
                            if (leftUserId !== currentUserId) {
                                console.log('Another member left, refreshing events');
                                fetchEvents();
                            } else {
                                console.log('Current user left, parent component will handle redirect');
                            }
                            break;
                        case 'memberKicked':
                            const kickedUserId = data.content.userId;
                            const isCurrentUserKicked = localStorage.getItem('userId') && parseInt(localStorage.getItem('userId') || '0') === kickedUserId;
                            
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
    }, [socket, groupId]);

    const handleResponse = async (eventId: number, status: string) => {
        try {
            setUpdatingEventId(eventId);
            const response = await axios.post(`${BASE_URL}/api/group/events/respond`, {
                eventId,
                groupId,
                status
            }, {
                withCredentials: true
            });

            if (response.data.success) {
                // The UI will be updated via WebSocket in real-time
                // We don't need to update the local state here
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
        return <div className="text-gray-500 p-4">Loading events...</div>;
    }

    if (error) {
        return <div className="text-red-500 p-4">{error}</div>;
    }

    if (!events || events.length === 0) {
        return <div className="text-gray-500 p-4">No events scheduled</div>;
    }

    return (
        <div className="space-y-4">
            {events.map((event) => (
                <Card 
                    key={event.eventId} 
                    className="w-full cursor-pointer hover:shadow-md transition-shadow" 
                    onClick={(e) => {
                        // Only handle click if it's directly on the card (not on buttons)
                        if (e.currentTarget === e.target || e.target instanceof Element && e.currentTarget.contains(e.target) && !e.target.closest('button')) {
                            handleEventClick(event.eventId);
                        }
                    }}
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
                    <Divider />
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

            <Modal 
                isOpen={isModalOpen} 
                onClose={closeModal}
                size="3xl"
            >
                <ModalContent>
                    {(onClose) => (
                        <>
                            <ModalHeader className="flex flex-col gap-1">Event Details</ModalHeader>
                            <ModalBody className="pb-6">
                                {selectedEvent && (
                                    <EventDetails eventId={selectedEvent} groupId={groupId} socket={socket} />
                                )}
                            </ModalBody>
                        </>
                    )}
                </ModalContent>
            </Modal>
        </div>
    );
}
