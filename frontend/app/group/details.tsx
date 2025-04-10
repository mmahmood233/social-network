'use client'

import { useEffect, useState, useRef, useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import axios from 'axios'
import { Button } from '@/components/ui/button'
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { 
  ArrowLeftIcon, 
  PlusIcon, 
  CalendarIcon, 
  ChatBubbleLeftRightIcon,
  UserPlusIcon
} from '@heroicons/react/24/outline'
import { 
  HandThumbUpIcon, 
  HandThumbDownIcon,
  ChatBubbleLeftIcon
} from '@heroicons/react/24/solid'
import { useWebSocket } from '@/contexts/WebSocketContext'
import { showSuccess, showError } from '@/utils/toast'

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'

// Create Post Modal Component
interface CreatePostModalProps {
  isOpen: boolean;
  onClose: () => void;
  groupId: number | null;
  onPostCreated: (newPost: any) => void;
}

function CreatePostModal({ isOpen, onClose, groupId, onPostCreated }: CreatePostModalProps) {
  const [content, setContent] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const { isConnected, sendMessage } = useWebSocket()

  // Debug the groupId on component mount
  useEffect(() => {
    console.log('CreatePostModal received groupId:', groupId, typeof groupId)
  }, [groupId])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!content.trim()) {
      showError('Post content cannot be empty')
      return
    }
    
    // Ensure groupId exists and is a valid number
    if (!groupId || isNaN(groupId)) {
      console.error('GroupId is invalid:', groupId)
      showError('Valid Group ID is required')
      return
    }
    
    console.log('Submitting post with groupId:', groupId)
    setIsSubmitting(true)
    
    try {
      // Create the payload with the exact structure expected by the backend
      // The backend expects "groupId" with lowercase "g" and uppercase "ID"
      const payload = {
        groupId: groupId,  // Exactly match the backend struct field name
        content: content.trim()
      }
      console.log('Creating post with payload:', payload)
      
      const response = await axios.post(
        `${BASE_URL}/api/groups/posts/create`, 
        payload,
        { withCredentials: true }
      )
      
      console.log('Post creation response:', response.data)
      
      if (response.data.success) {
        showSuccess('Post created successfully')
        setContent('')
        onClose()
        
        // Create a temporary post object to show immediately
        const tempPost = {
          id: response.data.postId || Date.now(),
          content: content.trim(),
          createdAt: new Date().toISOString(),
          userId: -1,
          nickname: 'You',
          avatar: '',
          likes: 0,
          dislikes: 0,
          comments: [],
          userReaction: null
        }
        
        // Add the new post to the posts state
        onPostCreated(tempPost)
        
        // Send WebSocket notification if connected
        if (isConnected) {
          try {
            sendMessage(JSON.stringify({
              type: 'newPost',
              groupId: groupId
            }))
          } catch (err) {
            console.error('Error sending WebSocket notification:', err)
          }
        }
      } else {
        throw new Error(response.data.error || 'Failed to create post')
      }
    } catch (error: any) {
      console.error('Error creating post:', error)
      showError(error.response?.data?.error || 'Failed to create post')
    } finally {
      setIsSubmitting(false)
    }
  }
  
  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Create Post</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit}>
          <div className="py-4">
            <Textarea
              placeholder="What's on your mind?"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="min-h-[100px]"
            />
          </div>
          <DialogFooter>
            <Button 
              variant="outline" 
              onClick={onClose}
              disabled={isSubmitting}
              type="button"
            >
              Cancel
            </Button>
            <Button 
              type="submit" 
              disabled={isSubmitting || !content.trim()}
              className="bg-black text-white hover:bg-gray-800"
            >
              {isSubmitting ? 'Posting...' : 'Post'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// Create Event Modal Component
interface CreateEventModalProps {
  isOpen: boolean;
  onClose: () => void;
  groupId: number | null;
  onEventCreated: (newEvent: any) => void;
}

function CreateEventModal({ isOpen, onClose, groupId, onEventCreated }: CreateEventModalProps) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [dateTime, setDateTime] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const { isConnected, sendMessage } = useWebSocket()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!title.trim()) {
      showError('Event title cannot be empty')
      return
    }
    
    if (!description.trim()) {
      showError('Event description cannot be empty')
      return
    }
    
    if (!dateTime) {
      showError('Event date and time are required')
      return
    }
    
    // Ensure groupId exists and is a valid number
    if (!groupId || isNaN(groupId)) {
      console.error('GroupId is invalid:', groupId)
      showError('Valid Group ID is required')
      return
    }
    
    console.log('Submitting event with groupId:', groupId)
    setIsSubmitting(true)
    
    try {
      // Format the date for the API
      const dateTimeObj = new Date(dateTime)
      
      // Create the payload with the exact structure expected by the backend
      const payload = {
        groupId: groupId,
        title: title.trim(),
        description: description.trim(),
        dateTime: dateTimeObj.toISOString() // Ensure we send ISO format to the server
      }
      
      console.log('Creating event with payload:', payload)
      
      const response = await axios.post(
        `${BASE_URL}/api/group/events/create`, 
        payload,
        { withCredentials: true }
      )
      
      console.log('Event creation response:', response.data)
      
      if (response.data.success) {
        showSuccess('Event created successfully')
        
        // Reset form
        setTitle('')
        setDescription('')
        setDateTime('')
        
        // Close modal
        onClose()
        
        // Create a temporary event object to show immediately
        const tempEvent = {
          id: response.data.eventId || Date.now(),
          title: title.trim(),
          description: description.trim(),
          dateTime: dateTimeObj.toISOString(),
          createdAt: new Date().toISOString(),
          creatorId: -1,
          creatorName: 'You',
          attendees: []
        }
        
        // Add the new event to the events state
        onEventCreated(tempEvent)
        
        // Send WebSocket notification if connected
        if (isConnected) {
          try {
            sendMessage(JSON.stringify({
              type: 'newEvent',
              groupId: groupId
            }))
          } catch (err) {
            console.error('Error sending WebSocket notification:', err)
          }
        }
      } else {
        throw new Error(response.data.error || 'Failed to create event')
      }
    } catch (err: any) {
      console.error('Error creating event:', err)
      showError(err.response?.data?.error || 'Failed to create event')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Create New Event</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="title">Event Title</Label>
            <Input
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Enter event title"
              required
            />
          </div>
          
          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe your event"
              className="min-h-[100px]"
              required
            />
          </div>
          
          <div className="space-y-2">
            <Label htmlFor="dateTime">Date & Time</Label>
            <Input
              id="dateTime"
              type="datetime-local"
              value={dateTime}
              onChange={(e) => setDateTime(e.target.value)}
              required
            />
          </div>
          
          <DialogFooter>
            <Button 
              type="button" 
              variant="outline" 
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button 
              type="submit"
              disabled={isSubmitting}
              className="bg-black text-white hover:bg-gray-800"
            >
              {isSubmitting ? (
                <div className="h-4 w-4 border-2 border-t-white border-white/30 rounded-full animate-spin"></div>
              ) : 'Create Event'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// Invite Members Modal Component
interface InviteMembersModalProps {
  isOpen: boolean;
  onClose: () => void;
  groupId: number | null;
}

function InviteMembersModal({ isOpen, onClose, groupId }: InviteMembersModalProps) {
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const { isConnected, sendMessage } = useWebSocket()
  const [groupTitle, setGroupTitle] = useState('')

  // Get group title for the invitation message
  useEffect(() => {
    if (groupId && isOpen) {
      const fetchGroupTitle = async () => {
        try {
          const response = await axios.get(`${BASE_URL}/api/groups/${groupId}`, {
            withCredentials: true
          })
          
          if (response.data && response.data.group) {
            setGroupTitle(response.data.group.title || '')
          }
        } catch (error) {
          console.error('Error fetching group title:', error)
        }
      }
      
      fetchGroupTitle()
    }
  }, [groupId, isOpen])

  // Search for users to invite
  const searchUsers = async () => {
    if (!searchQuery.trim() || !groupId) {
      setSearchResults([])
      return
    }
    
    try {
      setIsLoading(true)
      // Use the userlist endpoint with cache-busting parameter
      const response = await axios.get(`${BASE_URL}/api/userlist`, {
        params: { 
          _t: Date.now() // Cache-busting parameter to prevent caching
        },
        withCredentials: true
      })
      
      console.log('User list response:', response.data)
      
      if (response.data && response.data.users) {
        // Log the raw user data for debugging
        console.log('Raw user data from API:', response.data.users[0])
        
        // Filter users based on search query for client-side filtering
        const filteredUsers = response.data.users.filter((user: any) => {
          // Create searchable text from all available user fields
          const searchableText = [
            user.nickname || '',
            user.firstname || '',
            user.lastname || '',
            user.email || '',
            user.username || ''
          ].join(' ').toLowerCase()
          
          return searchableText.includes(searchQuery.toLowerCase())
        })
        
        // Map the users to the format expected by the UI
        const mappedUsers = filteredUsers.map((user: any) => {
          // Extract the display name from the user data
          let displayName = '';
          
          if (user.nickname && user.nickname.trim()) {
            displayName = user.nickname;
          } else if (user.firstname || user.lastname) {
            displayName = `${user.firstname || ''} ${user.lastname || ''}`.trim();
          } else if (user.email) {
            // Use email as last resort
            displayName = user.email.split('@')[0]; // Just use the part before @
          } else {
            displayName = `User ${user.user_id}`;
          }
          
          // Create a properly formatted user object
          const formattedUser = {
            id: user.user_id,
            name: displayName,
            nickname: user.nickname || '',
            avatar: user.avatar || '',
            role: 'member'
          }
          
          // Log each mapped user for debugging
          console.log('Mapped user:', formattedUser)
          
          return formattedUser
        })
        
        console.log('Filtered and mapped users:', mappedUsers)
        setSearchResults(mappedUsers || [])
      } else {
        console.log('No users in response or invalid format:', response.data)
        setSearchResults([])
      }
    } catch (error) {
      console.error('Error fetching users:', error)
      showError("Failed to fetch users")
    } finally {
      setIsLoading(false)
    }
  }

  // Send an invitation
  const inviteUser = async (userId: number) => {
    if (!groupId) {
      showError("Group ID is missing")
      return
    }
    
    try {
      setIsLoading(true)
      const response = await axios.post(
        `${BASE_URL}/api/groups/invite`,
        {
          groupId: groupId,
          inviteeId: userId
        },
        { withCredentials: true }
      )
      
      if (response.data.success) {
        showSuccess("Invitation sent successfully")
        
        // Update search results to show invited status
        setSearchResults(prev => 
          prev.map(user => 
            user.id === userId 
              ? { ...user, invited: true } 
              : user
          )
        )
        
        // Send WebSocket notification if connected
        if (isConnected) {
          try {
            sendMessage(JSON.stringify({
              type: 'invitation',
              groupId: groupId,
              groupTitle: groupTitle,
              inviteeId: userId,
              action: 'invite'
            }))
            
            // Dispatch a custom event to refresh invitations in other components
            window.dispatchEvent(new CustomEvent('refreshInvitations'))
          } catch (err) {
            console.error('Error sending WebSocket notification:', err)
          }
        }
      }
    } catch (error: any) {
      console.error('Error sending invitation:', error)
      
      // Handle specific error messages from the server
      const errorMessage = error.response?.data?.error || "Failed to send invitation"
      showError(errorMessage)
    } finally {
      setIsLoading(false)
    }
  }

  // Search users when query changes
  useEffect(() => {
    const delayDebounce = setTimeout(() => {
      if (searchQuery) {
        searchUsers()
      }
    }, 500)

    return () => clearTimeout(delayDebounce)
  }, [searchQuery, groupId])

  if (!isOpen) return null

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Invite Members</DialogTitle>
          <DialogDescription>
            Search for users to invite to your group.
          </DialogDescription>
        </DialogHeader>
        
        <div className="space-y-4">
          <div className="space-y-2">
            <label htmlFor="search" className="text-sm font-medium">
              Search Users
            </label>
            <Input
              id="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Enter username or name"
            />
          </div>
          
          <div className="max-h-60 overflow-y-auto space-y-2">
            {searchResults.length === 0 ? (
              searchQuery ? (
                <p className="text-center text-sm text-gray-500 py-4">
                  {isLoading ? 'Searching...' : 'No users found'}
                </p>
              ) : null
            ) : (
              searchResults.map((user: any) => (
                <div 
                  key={user.id} 
                  className="flex items-center justify-between p-3 border rounded-md hover:bg-gray-50"
                >
                  <div className="flex items-center gap-3">
                    <Avatar className="h-10 w-10 flex-shrink-0 border border-gray-200">
                      {user.avatar ? (
                        <AvatarImage src={user.avatar} alt={user.name} />
                      ) : (
                        <AvatarFallback className="bg-gray-200 text-gray-600">
                          {user.name ? user.name.charAt(0).toUpperCase() : '?'}
                        </AvatarFallback>
                      )}
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium truncate">
                        {user.name}
                      </p>
                      <p className="text-xs text-gray-500 truncate">
                        {user.role || 'member'}
                      </p>
                    </div>
                  </div>
                  
                  <Button
                    size="sm"
                    variant={user.invited ? "outline" : "default"}
                    className={user.invited ? "bg-gray-100 text-gray-600" : "bg-black text-white"}
                    disabled={isLoading || user.invited}
                    onClick={() => inviteUser(user.id)}
                  >
                    {user.invited ? "Invited" : "Invite"}
                  </Button>
                </div>
              ))
            )}
          </div>
        </div>
        
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default function GroupDetailsPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const groupIdParam = searchParams.get('id')
  const groupId = groupIdParam ? parseInt(groupIdParam) : null
  
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [group, setGroup] = useState<any>(null)
  const [isCreator, setIsCreator] = useState(false)
  const [members, setMembers] = useState<any[]>([])
  const [events, setEvents] = useState<any[]>([])
  const [posts, setPosts] = useState<any[]>([])
  const [allGroups, setAllGroups] = useState<any[]>([])
  const [isCreatePostModalOpen, setIsCreatePostModalOpen] = useState(false)
  const [isCreateEventModalOpen, setIsCreateEventModalOpen] = useState(false)
  const [isInviteMembersOpen, setIsInviteMembersOpen] = useState(false)
  const [commentTexts, setCommentTexts] = useState<{[postId: number]: string}>({})
  const [submittingComments, setSubmittingComments] = useState<{[postId: number]: boolean}>({})
  const [optimisticComments, setOptimisticComments] = useState<{[postId: number]: any[]}>({})
  const [expandedComments, setExpandedComments] = useState<{[postId: number]: boolean}>({})
  const [respondingToEvents, setRespondingToEvents] = useState<{[eventId: number]: boolean}>({})
  
  const { lastMessage, isConnected, sendMessage } = useWebSocket()
  
  // Cache reference for posts
  const postsCache = useRef<{
    [groupId: number]: {
      posts: any[];
      timestamp: number;
    }
  }>({})
  
  // Function to fetch posts with caching
  const fetchPosts = useCallback(async (groupId: number) => {
    try {
      console.log('Fetching posts for group:', groupId)
      
      const response = await axios.get(`${BASE_URL}/api/groups/posts?groupId=${groupId}`, {
        withCredentials: true
      })
      
      if (response.data.success) {
        console.log('Posts fetched successfully:', response.data.posts)
        const fetchedPosts = response.data.posts || []
        
        // Update the posts state
        setPosts(fetchedPosts)
        
        // Update the cache
        postsCache.current[groupId] = {
          posts: fetchedPosts,
          timestamp: Date.now()
        }
      } else {
        console.error('Failed to fetch posts:', response.data.error)
      }
    } catch (err) {
      console.error('Error fetching posts:', err)
      showError('Failed to load posts')
    }
  }, [])

  // Function to add a new post to the posts state
  const addNewPost = useCallback((newPost: any) => {
    setPosts(prevPosts => [newPost, ...prevPosts])
  }, [])

  // Function to add a new event to the events state
  const addNewEvent = useCallback((newEvent: any) => {
    // Ensure the event has proper date formatting before adding it
    const processedEvent = {
      ...newEvent,
      // Convert to ISO string if it's a Date object
      dateTime: newEvent.dateTime instanceof Date ? newEvent.dateTime.toISOString() : newEvent.dateTime,
      goingCount: newEvent.goingCount || 0,
      notGoingCount: newEvent.notGoingCount || 0
    };
    
    setEvents(prevEvents => [processedEvent, ...prevEvents]);
  }, []);

  // Function to add a new comment to a post
  const addNewComment = useCallback((postId: number, newComment: any) => {
    setPosts(prevPosts => 
      prevPosts.map(post => {
        if (post.id === postId) {
          // Create a new comments array if it doesn't exist
          const updatedComments = post.comments ? [...post.comments, newComment] : [newComment]
          return {
            ...post,
            comments: updatedComments
          }
        }
        return post
      })
    )
  }, [])

  // Function to fetch events for a group
  const fetchEvents = useCallback(async (groupId: number) => {
    try {
      console.log('Fetching events for group:', groupId)
      
      const response = await axios.get(`${BASE_URL}/api/group/events?groupId=${groupId}`, {
        withCredentials: true
      })
      
      if (response.data.success) {
        console.log('Events fetched successfully:', response.data.events)
        
        // Process the events to ensure date fields are properly formatted
        const processedEvents = (response.data.events || []).map((event: any) => ({
          ...event,
          // Ensure dateTime is properly formatted
          dateTime: event.event_date || event.dateTime || new Date().toISOString(),
          // Add default counts if not present
          goingCount: event.goingCount || 0,
          notGoingCount: event.notGoingCount || 0
        }));
        
        console.log('Processed events:', processedEvents);
        setEvents(processedEvents);
      } else {
        console.error('Failed to fetch events:', response.data.error)
      }
    } catch (err) {
      console.error('Error fetching events:', err)
      showError('Failed to load events')
    }
  }, [])

  // First fetch all groups to get the current group details
  useEffect(() => {
    const fetchGroups = async () => {
      try {
        const response = await axios.get(`${BASE_URL}/api/groups`, {
          withCredentials: true
        })
        
        if (response.data.success) {
          setAllGroups(response.data.groups || [])
        }
      } catch (err) {
        console.error('Error fetching groups:', err)
      }
    }
    
    fetchGroups()
  }, [])
  
  // Then use the group ID to find the correct group from the list
  useEffect(() => {
    if (!groupId || allGroups.length === 0) return
    
    const currentGroup = allGroups.find(g => g.id === groupId)
    
    if (currentGroup) {
      setGroup(currentGroup)
      console.log('Current group:', currentGroup)
      console.log('Is creator:', currentGroup.isCreator)
      setIsCreator(currentGroup.isCreator || currentGroup.creator?.id === currentGroup.userId)
      
      // Fetch actual members
      fetchMembers(groupId)
      
      // Fetch posts
      fetchPosts(groupId)
      
      // Fetch events
      fetchEvents(groupId)
      
      setLoading(false)
    } else {
      setError('Group not found')
      setLoading(false)
    }
  }, [groupId, allGroups, fetchPosts, fetchEvents])
  
  // Listen for WebSocket messages
  useEffect(() => {
    if (!lastMessage || !groupId) return
    
    try {
      // Check if lastMessage.data exists and is not undefined
      if (lastMessage.data) {
        const data = JSON.parse(lastMessage.data)
        
        // Handle new post notification
        if (data.type === 'newPost' && data.groupId === groupId) {
          console.log('Received new post notification via WebSocket')
          fetchPosts(groupId)
        }
        
        // Handle new comment notification
        if (data.type === 'newComment' && data.groupId === groupId) {
          console.log('Received new comment notification via WebSocket')
          // Only fetch if the comment is from another user (our own comments are handled optimistically)
          if (data.userId !== -1) { // -1 is the placeholder we use for our optimistic comments
            fetchPosts(groupId)
          }
        }
        
        // Handle new event notification
        if (data.type === 'newEvent' && data.groupId === groupId) {
          console.log('Received new event notification via WebSocket')
          fetchEvents(groupId)
        }
        
        // Handle event response notification
        if (data.type === 'eventResponse' && data.groupId === groupId) {
          console.log('Received event response notification via WebSocket')
          fetchEvents(groupId)
        }
      }
    } catch (err) {
      console.error('Error processing WebSocket message:', err)
    }
  }, [lastMessage, groupId, fetchPosts, fetchEvents])
  
  // Fetch events when group ID changes
  useEffect(() => {
    if (groupId) {
      fetchEvents(groupId)
    }
  }, [groupId, fetchEvents])
  
  // Function to fetch actual members
  const fetchMembers = async (groupId: number) => {
    try {
      // Use the correct API endpoint for fetching group members
      const response = await axios.get(`${BASE_URL}/api/groups/${groupId}/members`, {
        withCredentials: true
      })
      
      if (response.data.success) {
        // Get the members from the response
        const membersList = response.data.members || []
        setMembers(membersList)
      } else {
        // If we can't get the members, at least show the creator
        setMembers([{
          id: group.creatorId,
          name: group.creatorName || "Group Creator",
          avatar: "",
          role: "creator"
        }])
      }
    } catch (err) {
      console.error('Error fetching members:', err)
      // If API fails, at least show the creator
      setMembers([{
        id: group.creatorId,
        name: group.creatorName || "Group Creator",
        avatar: "",
        role: "creator"
      }])
    }
  }

  // Function to handle comment text change
  const handleCommentChange = (postId: number, text: string) => {
    setCommentTexts(prev => ({
      ...prev,
      [postId]: text
    }))
  }
  
  // Function to submit a comment
  const submitComment = async (postId: number) => {
    if (!groupId) {
      showError('Group ID is required')
      return
    }
    
    const commentText = commentTexts[postId]
    if (!commentText || !commentText.trim()) {
      showError('Comment cannot be empty')
      return
    }
    
    // Set submitting state for this post
    setSubmittingComments(prev => ({
      ...prev,
      [postId]: true
    }))
    
    // Generate a temporary ID for the optimistic comment
    const tempId = `temp-${Date.now()}`
    
    // Create an optimistic comment
    const optimisticComment = {
      id: tempId,
      userId: -1, // Will be replaced with real user ID from server
      content: commentText.trim(),
      createdAt: new Date().toISOString(),
      nickname: 'You', // Placeholder until we get real data
      avatar: '',
      likes: 0,
      dislikes: 0,
      userReaction: null,
      isOptimistic: true // Flag to identify optimistic comments
    }
    
    // Add to optimistic comments
    setOptimisticComments(prev => ({
      ...prev,
      [postId]: [...(prev[postId] || []), optimisticComment]
    }))
    
    // Update the UI immediately with the optimistic comment
    addNewComment(postId, optimisticComment)
    
    // Clear the comment text for this post immediately for better UX
    setCommentTexts(prev => ({
      ...prev,
      [postId]: ''
    }))
    
    try {
      console.log('Submitting comment with payload:', {
        postId: postId,
        content: commentText.trim(),
        groupId: groupId
      })
      
      const response = await axios.post(
        `${BASE_URL}/api/groups/comments/create`,
        {
          postId: postId,
          content: commentText.trim(),
          groupId: groupId
        },
        { withCredentials: true }
      )
      
      console.log('Comment creation response:', response.data)
      
      if (response.data.success) {
        showSuccess('Comment added')
        
        // Remove the optimistic comment now that we have the real one
        setOptimisticComments(prev => ({
          ...prev,
          [postId]: (prev[postId] || []).filter(c => c.id !== tempId)
        }))
        
        // Fetch the updated posts to get the real comment with server data
        fetchPosts(groupId)
        
        // Send WebSocket notification if connected
        if (isConnected) {
          try {
            sendMessage(JSON.stringify({
              type: 'newComment',
              groupId: groupId,
              postId: postId,
              userId: -1 // Indicate this is our own comment
            }))
          } catch (err) {
            console.error('Error sending WebSocket notification:', err)
          }
        }
      } else {
        // Remove the optimistic comment if the server request failed
        setOptimisticComments(prev => ({
          ...prev,
          [postId]: (prev[postId] || []).filter(c => c.id !== tempId)
        }))
        
        // Also remove from the posts state
        setPosts(prevPosts => 
          prevPosts.map(post => {
            if (post.id === postId && post.comments) {
              return {
                ...post,
                comments: post.comments.filter((c: any) => c.id !== tempId)
              }
            }
            return post
          })
        )
        
        throw new Error(response.data.error || 'Failed to add comment')
      }
    } catch (error: any) {
      console.error('Error adding comment:', error)
      showError(error.response?.data?.error || 'Failed to add comment')
      
      // Remove the optimistic comment if there was an error
      setOptimisticComments(prev => ({
        ...prev,
        [postId]: (prev[postId] || []).filter(c => c.id !== tempId)
      }))
      
      // Also remove from the posts state
      setPosts(prevPosts => 
        prevPosts.map(post => {
          if (post.id === postId && post.comments) {
            return {
              ...post,
              comments: post.comments.filter((c: any) => c.id !== tempId)
            }
          }
          return post
        })
      )
    } finally {
      // Clear submitting state
      setSubmittingComments(prev => ({
        ...prev,
        [postId]: false
      }))
    }
  }

  // Function to handle post reactions (likes/dislikes)
  const handlePostReaction = async (postId: number, reactionType: 'like' | 'dislike') => {
    if (!groupId) return
    
    try {
      // Optimistically update the UI
      setPosts(prevPosts => 
        prevPosts.map(post => {
          if (post.id === postId) {
            // Calculate new reaction counts based on current state
            let newLikes = post.likes || 0
            let newDislikes = post.dislikes || 0
            let newUserReaction: 'like' | 'dislike' | null = reactionType
            
            // If user already reacted with the same type, remove the reaction
            if (post.userReaction === reactionType) {
              newUserReaction = null
              if (reactionType === 'like') newLikes = Math.max(0, newLikes - 1)
              if (reactionType === 'dislike') newDislikes = Math.max(0, newDislikes - 1)
            } 
            // If user already reacted with the opposite type, switch the reaction
            else if (post.userReaction) {
              if (reactionType === 'like') {
                newLikes += 1
                newDislikes = Math.max(0, newDislikes - 1)
              } else {
                newDislikes += 1
                newLikes = Math.max(0, newLikes - 1)
              }
            } 
            // If user hasn't reacted yet, add the reaction
            else {
              if (reactionType === 'like') newLikes += 1
              if (reactionType === 'dislike') newDislikes += 1
            }
            
            return {
              ...post,
              likes: newLikes,
              dislikes: newDislikes,
              userReaction: newUserReaction
            }
          }
          return post
        })
      )
      
      // Send the reaction to the server
      const response = await axios.post(
        `${BASE_URL}/api/groups/posts/react`,
        {
          postId: postId,
          type: reactionType
        },
        { withCredentials: true }
      )
      
      if (!response.data.success) {
        throw new Error(response.data.error || 'Failed to update reaction')
      }
      
      // If we get here, the server accepted our reaction
      // We could update with the exact server values, but our optimistic update should be accurate
      
      // Send WebSocket notification if connected
      if (isConnected) {
        try {
          sendMessage(JSON.stringify({
            type: 'postReaction',
            groupId: groupId,
            postId: postId
          }))
        } catch (err) {
          console.error('Error sending WebSocket notification:', err)
        }
      }
    } catch (error: any) {
      console.error('Error updating reaction:', error)
      showError(error.response?.data?.error || 'Failed to update reaction')
      
      // Revert the optimistic update by fetching the latest data
      fetchPosts(groupId)
    }
  }
  
  // Function to handle comment reactions (likes/dislikes)
  const handleCommentReaction = async (commentId: number, postId: number, reactionType: 'like' | 'dislike') => {
    if (!groupId) return
    
    try {
      // Optimistically update the UI
      setPosts(prevPosts => 
        prevPosts.map(post => {
          if (post.id === postId && post.comments) {
            const updatedComments = post.comments.map((comment: any) => {
              if (comment.id === commentId) {
                // Calculate new reaction counts based on current state
                let newLikes = comment.likes || 0
                let newDislikes = comment.dislikes || 0
                let newUserReaction: 'like' | 'dislike' | null = reactionType
                
                // If user already reacted with the same type, remove the reaction
                if (comment.userReaction === reactionType) {
                  newUserReaction = null
                  if (reactionType === 'like') newLikes = Math.max(0, newLikes - 1)
                  if (reactionType === 'dislike') newDislikes = Math.max(0, newDislikes - 1)
                } 
                // If user already reacted with the opposite type, switch the reaction
                else if (comment.userReaction) {
                  if (reactionType === 'like') {
                    newLikes += 1
                    newDislikes = Math.max(0, newDislikes - 1)
                  } else {
                    newDislikes += 1
                    newLikes = Math.max(0, newLikes - 1)
                  }
                } 
                // If user hasn't reacted yet, add the reaction
                else {
                  if (reactionType === 'like') newLikes += 1
                  if (reactionType === 'dislike') newDislikes += 1
                }
                
                return {
                  ...comment,
                  likes: newLikes,
                  dislikes: newDislikes,
                  userReaction: newUserReaction
                }
              }
              return comment
            })
            
            return {
              ...post,
              comments: updatedComments
            }
          }
          return post
        })
      )
      
      // Send the reaction to the server
      const response = await axios.post(
        `${BASE_URL}/api/groups/comments/react`,
        {
          commentId: commentId,
          type: reactionType
        },
        { withCredentials: true }
      )
      
      if (!response.data.success) {
        throw new Error(response.data.error || 'Failed to update reaction')
      }
      
      // If we get here, the server accepted our reaction
      // We could update with the exact server values, but our optimistic update should be accurate
      
      // Send WebSocket notification if connected
      if (isConnected) {
        try {
          sendMessage(JSON.stringify({
            type: 'commentReaction',
            groupId: groupId,
            postId: postId,
            commentId: commentId
          }))
        } catch (err) {
          console.error('Error sending WebSocket notification:', err)
        }
      }
    } catch (error: any) {
      console.error('Error updating comment reaction:', error)
      showError(error.response?.data?.error || 'Failed to update reaction')
      
      // Revert the optimistic update by fetching the latest data
      fetchPosts(groupId)
    }
  }

  // Function to handle event responses (going/not_going)
  const handleEventResponse = async (eventId: number, status: 'going' | 'not_going') => {
    if (!groupId) return
    
    // Set responding state
    setRespondingToEvents(prev => ({
      ...prev,
      [eventId]: true
    }))
    
    try {
      // Optimistically update the UI
      setEvents(prevEvents => 
        prevEvents.map(event => {
          if (event.id === eventId) {
            // Get current response status
            const currentResponse = event.userResponse || null
            
            // Calculate new counts
            let newGoingCount = event.goingCount || 0
            let newNotGoingCount = event.notGoingCount || 0
            let newUserResponse: 'going' | 'not_going' | null = status
            
            // If user already responded with the same status, remove the response
            if (currentResponse === status) {
              newUserResponse = null
              if (status === 'going') {
                newGoingCount = Math.max(0, newGoingCount - 1)
              } else {
                newNotGoingCount = Math.max(0, newNotGoingCount - 1)
              }
            } 
            // If user already responded with the opposite status, switch the response
            else if (currentResponse) {
              if (status === 'going') {
                newGoingCount += 1
                newNotGoingCount = Math.max(0, newNotGoingCount - 1)
              } else {
                newNotGoingCount += 1
                newGoingCount = Math.max(0, newGoingCount - 1)
              }
            } 
            // If user hasn't responded yet, add the response
            else {
              if (status === 'going') {
                newGoingCount += 1
              } else {
                newNotGoingCount += 1
              }
            }
            
            return {
              ...event,
              goingCount: newGoingCount,
              notGoingCount: newNotGoingCount,
              userResponse: newUserResponse
            }
          }
          return event
        })
      )
      
      // Send the response to the server
      const response = await axios.post(
        `${BASE_URL}/api/group/events/respond`,
        {
          eventId: eventId,
          groupId: groupId,
          status: status
        },
        { withCredentials: true }
      )
      
      console.log('Event response result:', response.data)
      
      if (!response.data.success) {
        throw new Error(response.data.error || 'Failed to update response')
      }
      
      // If we get here, the server accepted our response
      // We could update with the exact server values, but our optimistic update should be accurate
      
      // Send WebSocket notification if connected
      if (isConnected) {
        try {
          sendMessage(JSON.stringify({
            type: 'eventResponse',
            groupId: groupId,
            eventId: eventId
          }))
        } catch (err) {
          console.error('Error sending WebSocket notification:', err)
        }
      }
    } catch (error: any) {
      console.error('Error updating event response:', error)
      showError(error.response?.data?.error || 'Failed to update response')
      
      // Revert the optimistic update by fetching the latest data
      fetchEvents(groupId)
    } finally {
      // Clear responding state
      setRespondingToEvents(prev => ({
        ...prev,
        [eventId]: false
      }))
    }
  }

  // Function to toggle comment section visibility
  const toggleComments = (postId: number) => {
    setExpandedComments(prev => ({
      ...prev,
      [postId]: !prev[postId]
    }))
  }

  // Function to safely format a date
  const formatEventDate = (dateString: string) => {
    try {
      // Log the input date string for debugging
      console.log('Formatting date:', dateString);
      
      // Handle different date formats
      let date;
      if (!dateString) {
        return "Date not available";
      }
      
      // Try to parse the date
      date = new Date(dateString);
      
      // Check if date is valid
      if (isNaN(date.getTime())) {
        console.warn("Invalid date:", dateString);
        return "Date not available";
      }
      
      // Format the date
      return date.toLocaleString(undefined, {
        month: 'numeric',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (error) {
      console.error("Error formatting date:", error, "for input:", dateString);
      return "Date not available";
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <div className="w-16 h-16 border-4 border-t-purple-600 border-purple-200 rounded-full animate-spin"></div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="container mx-auto p-6">
        <div className="bg-red-100 p-6 rounded-lg">
          <h2 className="text-xl font-bold text-red-600 mb-2">Error:</h2>
          <p className="text-red-600">{error}</p>
          <a href="/group">
            <Button className="mt-4 bg-gray-800 text-white">Back to Groups</Button>
          </a>
        </div>
      </div>
    )
  }

  if (!group) {
    return (
      <div className="container mx-auto p-6 text-center">
        <h2 className="text-2xl font-bold mb-4">Group not found</h2>
        <a href="/group">
          <Button>Back to Groups</Button>
        </a>
      </div>
    )
  }

  return (
    <div className="container mx-auto p-6 max-w-5xl">
      {/* Header with back button */}
      <div className="mb-6 flex items-center">
        <a href="/group" className="flex items-center text-gray-700 hover:text-gray-900">
          <ArrowLeftIcon className="h-5 w-5 mr-2" />
          <span>Back to Groups</span>
        </a>
        <span className="mx-2 text-gray-500">{group.title}</span>
      </div>
      
      {/* Group title and info */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold">{group.title}</h1>
        <div className="flex items-center text-sm text-gray-500 mt-1">
          <span className="flex items-center">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
            </svg>
            {group.members} members
          </span>
          <span className="mx-2">•</span>
          <span>Created on {new Date(group.createdAt).toLocaleDateString()}</span>
        </div>
        {group.description && (
          <p className="text-gray-600 mt-2">{group.description}</p>
        )}
      </div>
      
      {/* Action buttons */}
      <div className="flex space-x-2 mb-8">
        <Button 
          className="bg-black text-white hover:bg-gray-800 flex items-center"
          onClick={() => setIsCreatePostModalOpen(true)}
        >
          <PlusIcon className="h-5 w-5 mr-2" />
          Create Post
        </Button>
        
        <Button 
          variant="outline" 
          className="flex items-center gap-2"
          onClick={() => setIsCreateEventModalOpen(true)}
        >
          <CalendarIcon className="h-4 w-4" />
          Create Event
        </Button>
        
        <Button variant="outline" className="border-gray-300 flex items-center">
          <ChatBubbleLeftRightIcon className="h-5 w-5 mr-2" />
          Open Chat
        </Button>
        
        <Button 
          variant="ghost" 
          size="sm" 
          className="text-blue-600 hover:text-blue-800 flex items-center"
          onClick={() => setIsInviteMembersOpen(true)}
        >
          <UserPlusIcon className="h-4 w-4 mr-1" />
          Invite Members
        </Button>
      </div>
      
      {/* Members section */}
      <div className="mb-8 bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="flex justify-between items-center p-4 border-b">
          <h2 className="font-semibold text-lg">Members</h2>
          <Button 
            variant="ghost" 
            size="sm" 
            className="text-blue-600 hover:text-blue-800 flex items-center"
            onClick={() => setIsInviteMembersOpen(true)}
          >
            <UserPlusIcon className="h-4 w-4 mr-1" />
            Invite Members
          </Button>
        </div>
        
        <div className="p-4">
          {members.length === 0 ? (
            <p className="text-gray-500 text-center py-4">No members found</p>
          ) : (
            <div className="space-y-4">
              {members.map((member) => (
                <div key={member.id} className="flex items-center">
                  <Avatar className="h-10 w-10 mr-3">
                    <AvatarFallback className="bg-gray-200 text-gray-600">
                      {(member.nickname || member.name || '').charAt(0).toUpperCase()}
                    </AvatarFallback>
                    {member.avatar && <AvatarImage src={member.avatar} />}
                  </Avatar>
                  <div>
                    <p className="font-medium">{member.nickname || member.name}</p>
                    <p className="text-xs text-gray-500">
                      {member.role}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      
      {/* Events section */}
      <div className="mb-8 bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="flex justify-between items-center p-4 border-b">
          <h2 className="font-semibold text-lg">Events</h2>
          <Button 
            variant="outline" 
            className="flex items-center gap-2"
            onClick={() => setIsCreateEventModalOpen(true)}
          >
            <CalendarIcon className="h-4 w-4" />
            Create Event
          </Button>
        </div>
        
        <div className="p-4">
          {events.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              <CalendarIcon className="h-12 w-12 mx-auto mb-4 text-gray-300" />
              <p>No upcoming events</p>
              <p className="text-sm mt-2">Create an event to get started!</p>
            </div>
          ) : (
            <div className="space-y-4">
              {events.map((event) => (
                <div key={event.id} className="bg-white p-4 rounded-lg shadow">
                  <div className="flex flex-col">
                    <div className="flex justify-between items-start mb-2">
                      <h4 className="font-semibold text-lg">{event.title}</h4>
                      <div className="bg-blue-100 text-blue-800 px-2 py-1 rounded text-xs">
                        {formatEventDate(event.dateTime)}
                      </div>
                    </div>
                    
                    <p className="text-sm text-gray-600 mb-3">Created by {event.creatorName}</p>
                    <p className="text-sm mb-4">{event.description}</p>
                    
                    <div className="flex items-center text-sm text-gray-500 mt-2">
                      <div key={`going-${event.id}`} className="flex items-center mr-4">
                        <span className="inline-flex items-center justify-center w-5 h-5 bg-green-100 text-green-800 rounded-full mr-1">
                          <span className="text-xs">{event.goingCount || 0}</span>
                        </span>
                        <span>going</span>
                      </div>
                      
                      <div key={`not-going-${event.id}`} className="flex items-center">
                        <span className="inline-flex items-center justify-center w-5 h-5 bg-red-100 text-red-800 rounded-full mr-1">
                          <span className="text-xs">{event.notGoingCount || 0}</span>
                        </span>
                        <span>not going</span>
                      </div>
                    </div>
                    
                    <div className="flex mt-4 border-t pt-3">
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        className={`flex items-center ${
                          event.userResponse === 'going'
                            ? 'text-green-600 bg-green-50'
                            : 'text-green-600 hover:bg-green-50 hover:text-green-700'
                        } mr-2`}
                        onClick={() => handleEventResponse(event.id, 'going')}
                        disabled={respondingToEvents[event.id]}
                      >
                        {respondingToEvents[event.id] ? (
                          <div className="h-3 w-3 border-2 border-t-green-600 border-green-600/30 rounded-full animate-spin mr-1"></div>
                        ) : (
                          <span className={`w-2 h-2 ${event.userResponse === 'going' ? 'bg-green-500' : 'border border-green-500'} rounded-full mr-1`}></span>
                        )}
                        Going
                      </Button>
                      
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        className={`flex items-center ${
                          event.userResponse === 'not_going'
                            ? 'text-red-600 bg-red-50'
                            : 'text-red-600 hover:bg-red-50 hover:text-red-700'
                        }`}
                        onClick={() => handleEventResponse(event.id, 'not_going')}
                        disabled={respondingToEvents[event.id]}
                      >
                        {respondingToEvents[event.id] ? (
                          <div className="h-3 w-3 border-2 border-t-red-600 border-red-600/30 rounded-full animate-spin mr-1"></div>
                        ) : (
                          <span className={`w-2 h-2 ${event.userResponse === 'not_going' ? 'bg-red-500' : 'border border-red-500'} rounded-full mr-1`}></span>
                        )}
                        Not Going
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      
      {/* Posts section */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="p-4 border-b">
          <h2 className="font-semibold text-lg">Posts</h2>
        </div>
        
        <div className="p-4">
          {posts.length === 0 ? (
            <p className="text-gray-500 text-center py-4">No posts yet</p>
          ) : (
            <div className="space-y-6">
              {posts.map((post) => (
                <div key={post.id} className="border-b border-gray-100 pb-6 last:border-0 last:pb-0">
                  <div className="flex items-start mb-3">
                    <Avatar className="h-10 w-10 mr-3">
                      <AvatarFallback className="bg-gray-200 text-gray-600">
                        {post.nickname.charAt(0).toUpperCase()}
                      </AvatarFallback>
                      {post.avatar && <AvatarImage src={post.avatar} />}
                    </Avatar>
                    <div>
                      <p className="font-medium">{post.nickname}</p>
                      <p className="text-xs text-gray-500">
                        {new Date(post.createdAt).toLocaleString()}
                      </p>
                    </div>
                  </div>
                  
                  <div className="mb-3 whitespace-pre-wrap">{post.content}</div>
                  
                  <div className="flex items-center text-sm text-gray-500 mb-3">
                    <span className="mr-4">
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        className={`text-sm flex items-center gap-1 ${
                          post.userReaction === 'like' 
                            ? 'text-blue-600 bg-blue-50 hover:bg-blue-100 hover:text-blue-700' 
                            : 'text-gray-500 hover:text-blue-600 hover:bg-blue-50'
                        }`}
                        onClick={() => handlePostReaction(post.id, 'like')}
                      >
                        <HandThumbUpIcon className="h-4 w-4" />
                        <span>{post.likes || 0}</span>
                      </Button>
                    </span>
                    <span className="mr-4">
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        className={`text-sm flex items-center gap-1 ${
                          post.userReaction === 'dislike' 
                            ? 'text-red-600 bg-red-50 hover:bg-red-100 hover:text-red-700' 
                            : 'text-gray-500 hover:text-red-600 hover:bg-red-50'
                        }`}
                        onClick={() => handlePostReaction(post.id, 'dislike')}
                      >
                        <HandThumbDownIcon className="h-4 w-4" />
                        <span>{post.dislikes || 0}</span>
                      </Button>
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className={`text-sm flex items-center gap-1 ${
                        expandedComments[post.id]
                          ? 'text-blue-600 bg-blue-50 hover:bg-blue-100 hover:text-blue-700'
                          : 'text-gray-500 hover:text-blue-600 hover:bg-blue-50'
                      }`}
                      onClick={() => toggleComments(post.id)}
                    >
                      <ChatBubbleLeftIcon className="h-4 w-4" />
                      <span>{post.comments ? post.comments.length : 0}</span>
                    </Button>
                  </div>
                  
                  {/* Comments section - only show when expanded */}
                  {expandedComments[post.id] && (
                    <div className="mt-3 border-t border-gray-100 pt-3">
                      {/* Comments */}
                      {(post.comments && post.comments.length > 0) || (optimisticComments[post.id] && optimisticComments[post.id].length > 0) ? (
                        <div className="mb-4 pl-4 border-l-2 border-gray-100 space-y-4">
                          {/* Real comments from the server */}
                          {post.comments && post.comments.map((comment: any) => (
                            <div key={comment.id} className="flex items-start">
                              <Avatar className="h-8 w-8 mr-2">
                                <AvatarFallback className="bg-gray-200 text-gray-600 text-xs">
                                  {comment.nickname.charAt(0).toUpperCase()}
                                </AvatarFallback>
                                {comment.avatar && <AvatarImage src={comment.avatar} />}
                              </Avatar>
                              <div className="flex-1">
                                <div className="bg-gray-50 p-2 rounded-lg">
                                  <p className="font-medium text-sm">{comment.nickname}</p>
                                  <p className="text-sm">{comment.content}</p>
                                </div>
                                <div className="flex items-center mt-1 text-xs text-gray-500">
                                  <span className="mr-2">{new Date(comment.createdAt).toLocaleString()}</span>
                                  <span className="mr-2">
                                    <Button 
                                      variant="ghost" 
                                      size="sm" 
                                      className={`text-xs p-1 h-auto flex items-center gap-1 ${
                                        comment.userReaction === 'like' 
                                          ? 'text-blue-600 bg-blue-50 hover:bg-blue-100 hover:text-blue-700' 
                                          : 'text-gray-500 hover:text-blue-600 hover:bg-blue-50'
                                      }`}
                                      onClick={() => handleCommentReaction(comment.id, post.id, 'like')}
                                    >
                                      <HandThumbUpIcon className="h-3 w-3" />
                                      <span>{comment.likes || 0}</span>
                                    </Button>
                                  </span>
                                  <span>
                                    <Button 
                                      variant="ghost" 
                                      size="sm" 
                                      className={`text-xs p-1 h-auto flex items-center gap-1 ${
                                        comment.userReaction === 'dislike' 
                                          ? 'text-red-600 bg-red-50 hover:bg-red-100 hover:text-red-700' 
                                          : 'text-gray-500 hover:text-red-600 hover:bg-red-50'
                                      }`}
                                      onClick={() => handleCommentReaction(comment.id, post.id, 'dislike')}
                                    >
                                      <HandThumbDownIcon className="h-3 w-3" />
                                      <span>{comment.dislikes || 0}</span>
                                    </Button>
                                  </span>
                                </div>
                              </div>
                            </div>
                          ))}
                          
                          {/* Optimistic comments (not yet confirmed by server) */}
                          {optimisticComments[post.id] && optimisticComments[post.id].map((comment: any) => (
                            <div key={comment.id} className="flex items-start">
                              <Avatar className="h-8 w-8 mr-2">
                                <AvatarFallback className="bg-blue-100 text-blue-600 text-xs">
                                  {comment.nickname.charAt(0).toUpperCase()}
                                </AvatarFallback>
                              </Avatar>
                              <div className="flex-1">
                                <div className="bg-blue-50 p-2 rounded-lg border border-blue-100">
                                  <p className="font-medium text-sm">{comment.nickname} <span className="text-xs text-blue-500">(Sending...)</span></p>
                                  <p className="text-sm">{comment.content}</p>
                                </div>
                                <div className="flex items-center mt-1 text-xs text-gray-500">
                                  <span className="mr-2">Just now</span>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-gray-500 text-sm mb-4 pl-4">No comments yet. Be the first to comment!</p>
                      )}
                      
                      {/* Add comment form */}
                      <div className="flex items-center">
                        <Textarea 
                          placeholder="Write a comment..." 
                          className="min-h-0 h-8 text-sm py-1 resize-none"
                          value={commentTexts[post.id] || ''}
                          onChange={(e) => handleCommentChange(post.id, e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault()
                              submitComment(post.id)
                            }
                          }}
                        />
                        <Button 
                          size="sm" 
                          className="ml-2 bg-black text-white hover:bg-gray-800"
                          onClick={() => submitComment(post.id)}
                          disabled={submittingComments[post.id] || !commentTexts[post.id]?.trim()}
                        >
                          {submittingComments[post.id] ? (
                            <div className="h-4 w-4 border-2 border-t-white border-white/30 rounded-full animate-spin"></div>
                          ) : 'Post'}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      
      {/* Create Post Modal */}
      {groupId && (
        <CreatePostModal 
          isOpen={isCreatePostModalOpen}
          onClose={() => setIsCreatePostModalOpen(false)}
          groupId={groupId}
          onPostCreated={(newPost) => {
            // Add the new post to the posts state
            addNewPost(newPost)
            // Also fetch posts to ensure we have the latest data
            fetchPosts(groupId)
          }}
        />
      )}
      
      {/* Create Event Modal */}
      {groupId && (
        <CreateEventModal 
          isOpen={isCreateEventModalOpen}
          onClose={() => setIsCreateEventModalOpen(false)}
          groupId={groupId}
          onEventCreated={(newEvent) => {
            // Add the new event to the events state
            addNewEvent(newEvent)
            // Also fetch events to ensure we have the latest data
            fetchEvents(groupId)
          }}
        />
      )}
      
      {/* Invite Members Modal */}
      {groupId && (
        <InviteMembersModal 
          isOpen={isInviteMembersOpen}
          onClose={() => setIsInviteMembersOpen(false)}
          groupId={groupId}
        />
      )}
    </div>
  )
}
