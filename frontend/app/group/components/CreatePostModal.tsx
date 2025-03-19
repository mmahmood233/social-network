'use client'

import { useState } from 'react'
import { Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, Button } from "@nextui-org/react"
import axios from 'axios'

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'

interface CreatePostModalProps {
    isOpen: boolean
    onClose: () => void
    groupId: number
    onPostCreated: () => void
    socket: WebSocket | null
}

export default function CreatePostModal({ isOpen, onClose, groupId, onPostCreated, socket }: CreatePostModalProps) {
    const [content, setContent] = useState('')
    const [isLoading, setIsLoading] = useState(false)

    const handleSubmit = async () => {
        if (!content.trim()) return

        setIsLoading(true)
        try {
            // Check if WebSocket is available and connected
            if (socket && socket.readyState === WebSocket.OPEN) {
                // Send post via WebSocket for real-time updates
                socket.send(JSON.stringify({
                    type: 'groupPostEvent',
                    content: {
                        eventType: 'newPost',
                        groupId: groupId,
                        content: content.trim()
                    }
                }));
                
                // Clear content and close modal immediately
                // The post will be added to the UI when the WebSocket response is received
                setContent('');
                onClose();
            } else {
                // Fallback to REST API if WebSocket is not available
                const response = await axios.post(`${BASE_URL}/api/groups/posts/create`, {
                    groupId: groupId,
                    content: content.trim()
                }, {
                    withCredentials: true,
                    headers: {
                        'Content-Type': 'application/json'
                    }
                })

                if (response.data.success) {
                    setContent('')
                    onPostCreated()
                    onClose()
                } else {
                    console.error('Error creating post:', response.data.error)
                }
            }
        } catch (error) {
            console.error('Error creating post:', error)
        } finally {
            setIsLoading(false)
        }
    };

    const handleClose = () => {
        setContent('')
        onClose()
    }

    return (
        <Modal 
            isOpen={isOpen} 
            onClose={handleClose}
            size="lg"
        >
            <ModalContent>
                <ModalHeader>
                    <h2 className="text-xl">Create Post</h2>
                </ModalHeader>
                <ModalBody>
                    <textarea
                        placeholder="What's on your mind?"
                        value={content}
                        onChange={(e) => setContent(e.target.value)}
                        rows={3}
                        style={{ width: '100%', padding: '1rem', fontSize: '1rem', borderRadius: '0.5rem', resize: 'none' }}
                    />
                </ModalBody>
                <ModalFooter>
                    <Button
                        color="danger"
                        variant="light"
                        onPress={handleClose}
                    >
                        Cancel
                    </Button>
                    <Button
                        color="primary"
                        onPress={handleSubmit}
                        isLoading={isLoading}
                        isDisabled={!content.trim()}
                    >
                        Post
                    </Button>
                </ModalFooter>
            </ModalContent>
        </Modal>
    )
}
