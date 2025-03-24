'use client'

import { useState, useEffect } from 'react'
import { Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, Button } from "@nextui-org/react"
import axios from 'axios'

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'
const MAX_WORDS = 150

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
    const [wordCount, setWordCount] = useState(0)

    // Reset content and word count when modal opens
    useEffect(() => {
        if (isOpen) {
            setContent('')
            setWordCount(0)
        }
    }, [isOpen])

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

    const countWords = (text: string): number => {
        // Trim the text and split by whitespace to count words
        return text.trim() === '' ? 0 : text.trim().split(/\s+/).length;
    };

    const handleContentChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        const newContent = e.target.value;
        const newWordCount = countWords(newContent);
        
        // Only update if word count is within limit
        if (newWordCount <= MAX_WORDS) {
            setContent(newContent);
            setWordCount(newWordCount);
        } else {
            // If user exceeds the word limit, truncate to the last valid state
            // Find the position of the last word that keeps us under the limit
            const words = newContent.split(/\s+/);
            const validContent = words.slice(0, MAX_WORDS).join(' ');
            setContent(validContent);
            setWordCount(MAX_WORDS);
        }
    };

    const handleClose = () => {
        setContent('')
        setWordCount(0)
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
                        onChange={handleContentChange}
                        rows={3}
                        style={{ 
                            width: '100%', 
                            padding: '1rem', 
                            fontSize: '1rem', 
                            borderRadius: '0.5rem', 
                            resize: 'none',
                            border: wordCount === MAX_WORDS ? '1px solid #f31260' : '1px solid #e5e7eb'
                        }}
                    />
                    <div className="flex justify-end mt-2">
                        <span className={`text-sm ${wordCount === MAX_WORDS ? 'text-danger' : 'text-gray-500'}`}>
                            {wordCount}/{MAX_WORDS} words
                        </span>
                    </div>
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
