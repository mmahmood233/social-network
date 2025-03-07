'use client';

import { useState, useEffect } from 'react';
import { Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, Button, Input, Textarea } from "@nextui-org/react";
import axios from 'axios';

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';

interface CreateEventModalProps {
    isOpen: boolean;
    onClose: () => void;
    groupId: number;
    onEventCreated: () => void;
}

export default function CreateEventModal({ isOpen, onClose, groupId, onEventCreated }: CreateEventModalProps) {
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [dateTime, setDateTime] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');
    const [minDateTime, setMinDateTime] = useState('');

    useEffect(() => {
        const now = new Date();
        // Format to YYYY-MM-DDThh:mm
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        const hours = String(now.getHours()).padStart(2, '0');
        const minutes = String(now.getMinutes()).padStart(2, '0');
        
        const formattedDateTime = `${year}-${month}-${day}T${hours}:${minutes}`;
        setMinDateTime(formattedDateTime);
    }, []);

    const handleSubmit = async () => {
        if (!title.trim() || !description.trim() || !dateTime) {
            setError('Please fill in all fields');
            return;
        }

        setIsLoading(true);
        setError('');

        try {
            const response = await axios.post(`${BASE_URL}/api/group/events/create`, {
                groupId,
                title: title.trim(),
                description: description.trim(),
                dateTime: new Date(dateTime).toISOString()
            }, {
                withCredentials: true
            });

            if (response.data.success) {
                onEventCreated();
                onClose();
                setTitle('');
                setDescription('');
                setDateTime('');
            } else {
                setError(response.data.error || 'Failed to create event');
            }
        } catch (err) {
            setError('Failed to create event. Please try again.');
            console.error('Error creating event:', err);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose}>
            <ModalContent>
                <ModalHeader className="flex flex-col gap-1">Create Group Event</ModalHeader>
                <ModalBody>
                    {error && (
                        <div className="text-red-500 text-sm mb-4">{error}</div>
                    )}
                    <Input
                        label="Event Title"
                        placeholder="Enter event title"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                    />
                    <Textarea
                        label="Description"
                        placeholder="Enter event description"
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                    />
                    <Input
                        type="datetime-local"
                        label="Date and Time"
                        value={dateTime}
                        onChange={(e) => setDateTime(e.target.value)}
                        min={minDateTime}
                    />
                </ModalBody>
                <ModalFooter>
                    <Button color="danger" variant="light" onPress={onClose}>
                        Cancel
                    </Button>
                    <Button color="primary" onPress={handleSubmit} isLoading={isLoading}>
                        Create Event
                    </Button>
                </ModalFooter>
            </ModalContent>
        </Modal>
    );
}
