'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import axios from 'axios'
import { 
  Card, CardBody, CardHeader, Button, Modal, ModalContent, ModalHeader, 
  ModalBody, ModalFooter, Input
} from "@nextui-org/react"
import { Separator } from "@radix-ui/react-separator"
import { 
  PlusIcon, UserGroupIcon, UserPlusIcon, ChatBubbleLeftIcon,
  ArrowRightStartOnRectangleIcon, ExclamationCircleIcon, CalendarIcon
} from '@heroicons/react/24/outline'
import GroupJoinRequests from './components/GroupJoinRequests'
import AddMemberModal from './components/AddMemberModal'
import CreateEventModal from './components/CreateEventModal'
import GroupEvents from './components/GroupEvents'
import CreatePostModal from './components/CreatePostModal'
import GroupPosts from './components/GroupPosts'
import LogoutButton from '../components/LogoutButton'
import { showSuccess, showError, showInfo } from '../../utils/toast'

// Configure axios defaults
axios.defaults.withCredentials = true
axios.defaults.headers.common['Content-Type'] = 'application/json'

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'
const WS_URL = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:8080'

interface Group {
  id: number
  title: string
  description: string
  creatorId: number
  members: number
  isMember: boolean
  createdAt: string
  avatar?: string
}

interface Member {
  id: number
  nickname: string
  avatar?: string
  role: string
}

interface Post {
  id: number
  userId: number
  content: string
  createdAt: string
  nickname: string
  avatar?: string
  likes: number
  dislikes: number
  userReaction: string | null
  groupId: number
  comments: Array<{
    id: number
    content: string
    userId: number
    nickname: string
    avatar?: string
    createdAt: string
    likes: number
    dislikes: number
    userReaction: string | null
  }>
}

export default function GroupPage() {
  const router = useRouter()
  const [groups, setGroups] = useState<Group[] | null>(null)
  const [isOpen, setIsOpen] = useState(false)
  const [isEventModalOpen, setIsEventModalOpen] = useState(false)
  const [selectedGroup, setSelectedGroup] = useState<Group | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [newGroup, setNewGroup] = useState({ title: '', description: '' })
  const [refreshEvents, setRefreshEvents] = useState(0)
  const [currentUserId, setCurrentUserId] = useState<number | null>(null)
  const [members, setMembers] = useState<Member[]>([])
  const [showAddMember, setShowAddMember] = useState(false)
  const [isPostModalOpen, setIsPostModalOpen] = useState(false)
  const [posts, setPosts] = useState<Post[]>([])
  const [showAccessDeniedModal, setShowAccessDeniedModal] = useState(false)
  const [accessDeniedReason, setAccessDeniedReason] = useState<'not_member' | 'left' | 'kicked'>('not_member')
  const [isLeaveModalOpen, setIsLeaveModalOpen] = useState(false)
  const [isLeavingGroup, setIsLeavingGroup] = useState(false)
  const [leaveError, setLeaveError] = useState('')
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false)
  const [isDeletingGroup, setIsDeletingGroup] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const [isKickingMember, setIsKickingMember] = useState(false)
  const [kickError, setKickError] = useState('')
  const [socket, setSocket] = useState<WebSocket | null>(null)
  const [isConnected, setIsConnected] = useState(false)
  const [postCount, setPostCount] = useState(0)
  const [requestedGroups, setRequestedGroups] = useState<number[]>([])
  const [renderKey, setRenderKey] = useState(0) // Add render key state for forced re-renders
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  // Initialize WebSocket connection - only for notifications, not for group events
  useEffect(() => {
    // Initialize WebSocket connection
    const ws = new WebSocket(`${WS_URL}/ws`);
    
    ws.onopen = () => {
      console.log('WebSocket connected');
      setSocket(ws);
      setIsConnected(true);
      
      // Send a heartbeat every 30 seconds to keep the connection alive
      const heartbeatInterval = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'heartbeat' }));
        }
      }, 30000);
      
      // Clean up the interval when the component unmounts
      return () => clearInterval(heartbeatInterval);
    };
    
    ws.onclose = () => {
      console.log('WebSocket disconnected');
      setSocket(null);
      setIsConnected(false);
    };
    
    // Cleanup function
    return () => {
      ws.close();
    };
  }, []);

  // Optimized initial data loading
  useEffect(() => {
    // Start fetching groups immediately
    fetchGroups();
    
    // Fetch current user ID in parallel
    const fetchUser = async () => {
      try {
        // Use cached user ID if available for immediate use
        const cachedUserId = localStorage.getItem('userId');
        if (cachedUserId) {
          setCurrentUserId(parseInt(cachedUserId));
        }
        
        // Always fetch fresh user data
        const response = await fetch(`${BASE_URL}/api/user?_t=${Date.now()}`, {
          credentials: 'include',
          headers: {
            'Cache-Control': 'no-cache'
          }
        });
        
        if (!response.ok) throw new Error('Failed to fetch user');
        
        const data = await response.json();
        setCurrentUserId(data.userId);
        localStorage.setItem('userId', data.userId.toString());
        setIsLoggedIn(true);
      } catch (err) {
        console.error('Error fetching user:', err);
        // Single retry with shorter timeout
        setTimeout(fetchUser, 1000);
      }
    };
    
    fetchUser();
    
    // Check if we need to refresh based on URL parameter
    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      const shouldRefresh = urlParams.get('refresh');
      
      if (shouldRefresh === 'true') {
        console.log('Refresh parameter detected, refreshing groups');
        // Remove the parameter from URL to prevent repeated refreshes
        const newUrl = new URL(window.location.href);
        newUrl.searchParams.delete('refresh');
        window.history.replaceState({}, '', newUrl.toString());
        
        // Clear cache and fetch fresh data with force refresh
        sessionStorage.removeItem('cachedGroups');
        sessionStorage.removeItem('cachedGroupsTimestamp');
        fetchGroups(0, true);
      }
    }

    // Add event listeners for invitation responses
    const handleInvitationAccepted = (event: CustomEvent) => {
      const { groupId, groupTitle, memberCount } = event.detail;
      
      console.log('Invitation accepted locally:', event.detail);
      
      // Update groups list to include the newly joined group
      setGroups(prevGroups => {
        if (!prevGroups) return prevGroups;
        
        // Check if the group is already in the list
        const groupExists = prevGroups.some(g => g.id === groupId);
        
        if (groupExists) {
          // Update the existing group to show the user is now a member
          return prevGroups.map(g => 
            g.id === groupId ? { ...g, isMember: true, members: memberCount || g.members } : g
          );
        } else {
          // Fetch the group details to add it to the list
          fetch(`${BASE_URL}/api/groups/${groupId}`, {
            credentials: 'include'
          })
          .then(res => res.json())
          .then(data => {
            if (data.success) {
              setGroups(prevGroups => {
                if (!prevGroups) return [data.group];
                return [...prevGroups, data.group];
              });
            }
          })
          .catch(err => console.error('Error fetching new group:', err));
          
          return prevGroups;
        }
      });
      
      // Show a toast notification
      showSuccess(`You have joined the group "${groupTitle}"`);
    };

    const handleInvitationRejected = (event: CustomEvent) => {
      console.log('Invitation rejected locally:', event.detail);
      // No need to update groups list as the user rejected the invitation
    };

    const handleRefreshInvitations = () => {
      console.log('Refreshing invitations');
      // This will be handled by the GroupInvitations component
    };

    window.addEventListener('invitationAcceptedLocally', handleInvitationAccepted as EventListener);
    window.addEventListener('invitationRejectedLocally', handleInvitationRejected as EventListener);
    window.addEventListener('refreshInvitations', handleRefreshInvitations as EventListener);

    return () => {
      window.removeEventListener('invitationAcceptedLocally', handleInvitationAccepted as EventListener);
      window.removeEventListener('invitationRejectedLocally', handleInvitationRejected as EventListener);
      window.removeEventListener('refreshInvitations', handleRefreshInvitations as EventListener);
    };
  }, []);

  useEffect(() => {
    // Check for group ID in URL query parameters on initial load
    if (typeof window !== 'undefined' && groups) {
      const urlParams = new URLSearchParams(window.location.search);
      const groupId = urlParams.get('id');
      if (groupId) {
        const id = parseInt(groupId);
        if (!isNaN(id)) {
          const group = groups.find(g => g.id === id);
          if (group && group.isMember) {
            // Only set the selected group if the user is a member
            setSelectedGroup(group);
          }
          // IMPORTANT: Never show access denied modal on page load/refresh
          // The modal should only appear when a user explicitly clicks on a group
        }
      }
    }
  }, [groups]);

  useEffect(() => {
    // Automatically fetch members and posts when group is selected
    if (selectedGroup) {
      fetchMembers();
      fetchPosts();
    }
  }, [selectedGroup]);

  useEffect(() => {
    // Check if there's a group ID in the URL
    const url = new URL(window.location.href);
    const groupId = url.searchParams.get('id');
    
    if (groupId && groups) {
      const group = groups.find(g => g.id === parseInt(groupId));
      if (group) {
        if (group.isMember) {
          // If user is a member, set the selected group and members will be fetched automatically
          setSelectedGroup(group);
          console.log('Auto-selecting group from URL:', group.title);
        } else {
          // If user is not a member, don't show modal but just log it
          console.log('User is not a member of the group in URL, not showing access denied modal');
        }
      }
    }
  }, [groups]);

  // No longer subscribing to group events via WebSocket
  // We'll rely on regular API calls for updates

  useEffect(() => {
    // Handle WebSocket messages
    if (socket) {
      socket.onmessage = (event) => {
        const data = JSON.parse(event.data);
        console.log('WebSocket message received:', data);
        
        if (data.type === 'error') {
          setError(data.content);
          return;
        }
        
        // Only handle notifications - removed group event handling
        if (data.type === 'notification') {
          handleNotification(data);
        }
      };

      socket.onerror = (error) => {
        console.error('WebSocket error:', error);
        setIsConnected(false);
      };
    }
  }, [socket]);

  useEffect(() => {
    // Listen for local join request accepted events (from other browser tabs/windows)
    const handleLocalJoinRequestAccepted = (event: CustomEvent) => {
      const { userId, groupId, username, memberCount } = event.detail;
      
      console.log('Local join request accepted event:', event.detail);
      
      // If this is the current user, update their UI
      if (userId === currentUserId) {
        // Update groups list to show the user is now a member
        setGroups(prevGroups => {
          if (!prevGroups) return prevGroups;
          
          return prevGroups.map(g => 
            g.id === groupId ? { ...g, isMember: true, members: memberCount || g.members } : g
          );
        });
        
        // If this is the currently selected group, update it too
        if (selectedGroup && selectedGroup.id === groupId) {
          setSelectedGroup(prev => {
            if (prev) {
              return { ...prev, isMember: true, members: memberCount || prev.members };
            }
            return prev;
          });
          
          // Show a toast notification
          showSuccess(`Your request to join the group has been accepted`);
          
          // Refresh groups to get the latest data with force refresh
          fetchGroups(0, true);
          
          // The WebSocket will handle notifying other users
        } else {
          // This is for other users in the group - update the member count
          if (memberCount) {
            // Update groups list with the new member count
            setGroups(prevGroups => {
              if (!prevGroups) return prevGroups;
              
              return prevGroups.map(g => 
                g.id === groupId ? { ...g, members: memberCount } : g
              );
            });
            
            // If this is the currently selected group, update it too
            if (selectedGroup && selectedGroup.id === groupId) {
              setSelectedGroup(prev => {
                if (prev) {
                  return { ...prev, members: memberCount };
                }
                return prev;
              });
              
              // Also refresh the members list
              fetchMembers();
            }
          }
        }
      }
    };
    
    window.addEventListener('joinRequestAcceptedLocally', handleLocalJoinRequestAccepted as EventListener);
    window.addEventListener('memberCountUpdated', handleMemberCountUpdated as EventListener);

    return () => {
      window.removeEventListener('joinRequestAcceptedLocally', handleLocalJoinRequestAccepted as EventListener);
      window.removeEventListener('memberCountUpdated', handleMemberCountUpdated as EventListener);
    };
  }, [currentUserId, groups, selectedGroup]);

  useEffect(() => {
    // Listen for user kicked from group events from other pages
    const handleUserKickedFromGroup = (event: CustomEvent) => {
      const { groupId, groupTitle } = event.detail;
      
      console.log('User kicked from group event received:', event.detail);
      
      // Show error toast notification
      showError(`You have been kicked from the group "${groupTitle}"`);
      
      // Remove the group from the groups list
      setGroups(prevGroups => {
        if (!prevGroups) return prevGroups;
        return prevGroups.filter(g => g.id !== parseInt(groupId));
      });
      
      // If this is the currently selected group, clear the selection
      if (selectedGroup && selectedGroup.id === parseInt(groupId)) {
        setSelectedGroup(null);
      }
      
      // Immediately redirect to the groups page
      router.push('/group');
      
      // Immediately fetch all groups to ensure the list is up-to-date with force refresh
      setTimeout(() => {
        fetchGroups();
      }, 100);
      
      // The WebSocket will handle notifying other users
    };

    // Add event listener
    window.addEventListener('userKickedFromGroup', handleUserKickedFromGroup as EventListener);
    
    // Remove event listener on cleanup
    return () => {
      window.removeEventListener('userKickedFromGroup', handleUserKickedFromGroup as EventListener);
    };
  }, [selectedGroup]);

  useEffect(() => {
    // Add a periodic refresh mechanism to ensure data stays current
    // Use a more efficient approach that doesn't block the UI
    let refreshTimeout: NodeJS.Timeout;
    
    const scheduleNextRefresh = () => {
      refreshTimeout = setTimeout(async () => {
        // Only log if in development
        if (process.env.NODE_ENV === 'development') {
          console.log('Performing background refresh of groups data');
        }
        
        // Use a non-blocking approach
        try {
          // Don't show loading state for background refreshes
          const response = await axios.get(`${BASE_URL}/api/groups?_t=${Date.now()}`, {
            withCredentials: true,
            // Add timeout to prevent hanging requests
            timeout: 8000
          });
          
          if (response.data.success) {
            // Update cache
            sessionStorage.setItem('cachedGroups', JSON.stringify(response.data.groups));
            sessionStorage.setItem('cachedGroupsTimestamp', Date.now().toString());
            
            // Update state without showing loading indicator
            setGroups(response.data.groups);
          }
          
          // If a group is selected, also refresh its data
          if (selectedGroup) {
            fetchMembers();
            fetchPosts();
          }
        } catch (err) {
          console.error('Background refresh error:', err);
        }
        
        // Schedule next refresh
        scheduleNextRefresh();
      }, 60000); // Reduced to 1 minute for more frequent updates
    };
    
    // Start the refresh cycle
    scheduleNextRefresh();
    
    return () => clearTimeout(refreshTimeout);
  }, [selectedGroup]);

  useEffect(() => {
    // Listen for forceGroupUIUpdate events to trigger a re-render
    const handleForceGroupUIUpdate = () => {
      console.log('Force group UI update event received');
      setRenderKey(prev => prev + 1);
    };

    window.addEventListener('forceGroupUIUpdate', handleForceGroupUIUpdate as EventListener);

    return () => {
      window.removeEventListener('forceGroupUIUpdate', handleForceGroupUIUpdate as EventListener);
    };
  }, []);

  useEffect(() => {
    // Fetch groups on initial load
    if (isLoggedIn) {
      fetchGroups();
      
      // Fetch user's join requests
      const fetchJoinRequests = async () => {
        try {
          const response = await axios.get(`${BASE_URL}/api/groups/requests`, {
            withCredentials: true
          });
          
          if (response.data.success && response.data.requests) {
            // Extract the group IDs from the requests
            const requestedGroupIds = response.data.requests.map((req: any) => req.groupId);
            setRequestedGroups(requestedGroupIds);
          }
        } catch (err) {
          console.error('Error fetching join requests:', err);
        }
      };
      
      fetchJoinRequests();
    }
  }, [isLoggedIn]);

  const handleGroupSelection = (group: Group) => {
    if (!group.isMember) {
      // User is not a member, show access denied modal
      setAccessDeniedReason('not_member');
      setShowAccessDeniedModal(true);
      // Update URL with group ID to maintain state, but only when user explicitly clicks
      const url = new URL(window.location.href);
      url.searchParams.set('id', group.id.toString());
      window.history.pushState({}, '', url.toString());
    } else {
      // User is a member, show group details
      setSelectedGroup(group);
      // Update URL with group ID to maintain state
      const url = new URL(window.location.href);
      url.searchParams.set('id', group.id.toString());
      window.history.pushState({}, '', url.toString());
    }
  }

  const createGroup = async () => {
    if (!newGroup.title.trim()) {
      setError('Group title is required')
      return
    }

    try {
      const response = await axios.post(`${BASE_URL}/api/groups/create`, newGroup)
      
      if (response.data.success) {
        // Add the new group to the list
        const createdGroup = response.data.group;
        
        // Update groups in state
        setGroups(prevGroups => {
          if (!prevGroups) return [createdGroup];
          const updatedGroups = [...prevGroups, createdGroup];
          
          // Update the cache with the new group included
          sessionStorage.setItem('cachedGroups', JSON.stringify(updatedGroups));
          sessionStorage.setItem('cachedGroupsTimestamp', Date.now().toString());
          
          return updatedGroups;
        });
        
        // Close the modal and reset form
        setIsOpen(false)
        setNewGroup({ title: '', description: '' })
        setError('')
        
        // No longer using WebSockets for group events
        // The server will handle notifications through the regular notification system
        
        // Select the newly created group
        handleGroupSelection(createdGroup);
      } else {
        setError(response.data.error || 'Failed to create group')
      }
    } catch (err) {
      console.error('Error creating group:', err)
      setError('Error creating group')
    }
  }

  const inviteUser = async (userId: number) => {
    if (!selectedGroup) return
    
    try {
      const response = await axios.post(`${BASE_URL}/api/groups/invite`, {
        groupId: selectedGroup.id,
        inviteeId: userId
      })
      
      if (response.data.success) {
        // No longer using WebSockets for group invitations
        // The server will handle notifications through the regular notification system
        
        // Close the modal
        setShowAddMember(false)
      } else {
        setError(response.data.error || 'Failed to invite user')
      }
    } catch (err) {
      console.error('Error inviting user:', err)
      setError('Error inviting user')
    }
  }

  const requestToJoin = async (groupId: number) => {
    try {
      const response = await axios.post(`${BASE_URL}/api/groups/request`, {
        groupId
      }, {
        withCredentials: true
      })
      
      if (response.data.success) {
        fetchGroups()
        setRequestedGroups(prevGroups => [...prevGroups, groupId])
      }
    } catch (err: any) {
      console.error('Error sending join request:', err)
      if (err.response?.data?.message) {
        // Handle specific error messages
        console.log(err.response.data.message)
      }
    }
  }

  // Optimized fetchGroups function with caching and faster loading
  const fetchGroups = async (retryCount = 0, forceRefresh = false) => {
    // Only show loading state on initial load, not on background refreshes
    if (retryCount === 0 && !groups) {
      setIsLoading(true);
    }
    
    // Use cached data first if available to improve perceived performance
    // Skip cache if forceRefresh is true (for after group creation/updates)
    const cachedGroups = forceRefresh ? null : sessionStorage.getItem('cachedGroups');
    const cachedTimestamp = forceRefresh ? null : sessionStorage.getItem('cachedGroupsTimestamp');
    const now = Date.now();
    const cacheAge = cachedTimestamp ? now - parseInt(cachedTimestamp) : Infinity;
    
    // If we have cached data less than 30 seconds old, use it immediately
    if (cachedGroups && cacheAge < 30000 && !groups && !forceRefresh) {
      try {
        const parsedGroups = JSON.parse(cachedGroups);
        console.log('Using cached groups data for immediate display');
        setGroups(parsedGroups);
        setIsLoading(false);
        
        // Process URL parameters with cached data
        handleGroupFromUrl(parsedGroups);
      } catch (e) {
        console.error('Error parsing cached groups:', e);
        // Continue with fresh fetch if cache parsing fails
      }
    }
    
    // Always fetch fresh data, even if we used the cache
    try {
      // Add cache busting parameter to prevent browser caching
      const response = await axios.get(`${BASE_URL}/api/groups?_t=${Date.now()}`, {
        withCredentials: true,
        // Add timeout to prevent hanging requests
        timeout: 8000
      });
      
      if (response.data.success) {
        // Cache the fresh data
        sessionStorage.setItem('cachedGroups', JSON.stringify(response.data.groups));
        sessionStorage.setItem('cachedGroupsTimestamp', now.toString());
        
        // Update state with fresh data
        setGroups(response.data.groups);
        
        // Process URL parameters with fresh data
        handleGroupFromUrl(response.data.groups);
      } else {
        console.error('Error in groups response:', response.data.error);
        if (retryCount < 2) { // Reduced retry count for faster experience
          console.log(`Retrying groups fetch (${retryCount + 1}/2)...`);
          setTimeout(() => fetchGroups(retryCount + 1), 800); // Reduced timeout
          return;
        }
      }
    } catch (err: any) {
      console.error('Error fetching groups:', err);
      
      // Check if it's an authentication error
      if (err.response && (err.response.status === 401 || err.response.status === 403)) {
        if (retryCount < 2) {
          console.log(`Authentication error, retrying groups fetch (${retryCount + 1}/2)...`);
          setTimeout(() => fetchGroups(retryCount + 1), 1000); // Reduced timeout
          return;
        }
        // After retries, show a helpful message
        showError('Session expired. Please refresh the page.');
      } else if (retryCount < 2) {
        // For other errors, also retry
        console.log(`Error fetching groups, retrying (${retryCount + 1}/2)...`);
        setTimeout(() => fetchGroups(retryCount + 1), 1000); // Reduced timeout
        return;
      }
    } finally {
      // Always ensure loading state is cleared
      setIsLoading(false);
    }
  }
  
  // Helper function to handle group selection from URL
  const handleGroupFromUrl = (groupsData: Group[]) => {
    if (typeof window !== 'undefined' && !selectedGroup && groupsData) {
      const urlParams = new URLSearchParams(window.location.search);
      const groupId = urlParams.get('id');
      
      if (groupId) {
        const id = parseInt(groupId);
        if (!isNaN(id)) {
          const group = groupsData.find((g: Group) => g.id === id);
          if (group) {
            if (group.isMember) {
              console.log('Auto-selecting group from URL:', group.title);
              setSelectedGroup(group);
            } else {
              console.log('User is not a member of the group in URL, not showing access denied modal');
              // Don't show error toast anymore
              // showError('Group not found or you do not have access to it');
            }
          } else {
            console.log('Group not found in fetched groups');
            // Don't show error toast anymore
            // showError('Group not found or you do not have access to it');
          }
        }
      }
    }
  }

  const fetchMembers = async () => {
    if (!selectedGroup) return
    
    try {
      console.log('Fetching members for group:', selectedGroup.id);
      const response = await axios.get(`${BASE_URL}/api/groups/${selectedGroup.id}/members`, {
        withCredentials: true
      })
      
      if (response.data.success) {
        console.log('Members fetched successfully:', response.data.members);
        
        setMembers(response.data.members);
        
        // Debug: Check if current user is in the members list
        if (currentUserId) {
          const isCurrentUserInMembers = response.data.members.some(
            (member: Member) => member.id === Number(currentUserId)
          );
          console.log('Is current user in members list?', isCurrentUserInMembers);
          
          // If the user created this group but is not in the members list, add them
          if (!isCurrentUserInMembers && selectedGroup.creatorId === Number(currentUserId)) {
            console.log('Current user created this group but is not in members list. Adding them.');
            // Fetch current user details to add to members list
            try {
              const userResponse = await axios.get(`${BASE_URL}/api/users/${currentUserId}`);
              if (userResponse.data.success) {
                const currentUser = {
                  id: Number(currentUserId),
                  nickname: userResponse.data.user.nickname || 'User',
                  avatar: userResponse.data.user.avatar || undefined,
                  role: 'creator'
                };
                setMembers(prevMembers => [currentUser, ...prevMembers]);
                console.log('Added current user to members list:', currentUser);
              }
            } catch (err) {
              console.error('Error fetching current user details:', err);
            }
          }
        }
      } else {
        console.error('Failed to fetch members:', response.data.error);
      }
    } catch (err) {
      console.error('Error fetching members:', err);
      
      // If there's an error fetching members but the user is the creator, show them as a member
      if (currentUserId && selectedGroup && selectedGroup.creatorId === Number(currentUserId)) {
        try {
          const userResponse = await axios.get(`${BASE_URL}/api/users/${currentUserId}`);
          if (userResponse.data.success) {
            const currentUser = {
              id: Number(currentUserId),
              nickname: userResponse.data.user.nickname || 'User',
              avatar: userResponse.data.user.avatar || undefined,
              role: 'creator'
            };
            setMembers([currentUser]);
            console.log('Error fetching members, but added current user as creator:', currentUser);
          }
        } catch (userErr) {
          console.error('Error fetching current user details after member fetch error:', userErr);
          // Last resort: add a minimal user object
          setMembers([{
            id: Number(currentUserId),
            nickname: 'You (Creator)',
            role: 'creator'
          }]);
        }
      } else {
        // If all else fails, set empty members array
        setMembers([]);
      }
    }
  }

  const fetchPosts = async () => {
    if (!selectedGroup) return
    
    try {
      const response = await axios.get(`${BASE_URL}/api/groups/posts`, {
        params: { groupId: selectedGroup.id },
        withCredentials: true,
        headers: {
          'Content-Type': 'application/json'
        }
      })
      
      if (response.data.success) {
        console.log('Fetched posts:', response.data.posts);
        const transformedPosts = response.data.posts.map((post: any) => ({
          id: post.id,
          userId: post.userId,
          content: post.content,
          createdAt: post.createdAt,
          nickname: post.nickname || 'Anonymous',
          avatar: post.avatar || undefined,
          likes: post.likes,
          dislikes: post.dislikes,
          userReaction: post.userReaction || null,
          groupId: selectedGroup.id
        }));
        console.log('Transformed posts:', transformedPosts);
        setPosts(transformedPosts);
      }
    } catch (err) {
      console.error('Error fetching posts:', err)
      setPosts([])
    }
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault()
    
    // Validate both title and description are provided
    if (!newGroup.title.trim()) {
      setError('Group title is required')
      return
    }
    
    if (!newGroup.description.trim()) {
      setError('Group description is required')
      return
    }
    
    try {
      const response = await axios.post(`${BASE_URL}/api/groups`, newGroup)
      if (response.data.success) {
        onClose()
        fetchGroups()
      } else {
        setError(response.data.error || 'Failed to create group')
      }
    } catch (err) {
      console.error('Error creating group:', err)
      setError('Failed to create group')
    }
  }

  const handleJoinRequest = async (groupId: number) => {
    try {
      const response = await axios.post(`${BASE_URL}/api/groups/join`, {
        groupId: groupId
      }, {
        withCredentials: true
      })
      
      if (response.data.success) {
        fetchGroups()
        setRequestedGroups(prevGroups => [...prevGroups, groupId])
      }
    } catch (err: any) {
      console.error('Error sending join request:', err)
      if (err.response?.data?.message) {
        // Handle specific error messages
        console.log(err.response.data.message)
      }
    }
  }

  const handleOpenChat = (groupId: number) => {
    if (!groupId) return
    router.push(`/chat/group/${groupId}`)
  }

  const onOpen = () => setIsOpen(true)
  const onClose = () => {
    setIsOpen(false)
    setError('')
    setNewGroup({ title: '', description: '' })
  }

  const handlePostModalClose = () => {
    setIsPostModalOpen(false);
    fetchPosts(); // Fetch posts when modal closes
  };

  const handlePostReaction = async (postId: number, type: 'like' | 'dislike') => {
    try {
      const response = await axios.post(`${BASE_URL}/api/groups/posts/react`, {
        postId,
        type
      }, {
        withCredentials: true,
        headers: {
          'Content-Type': 'application/json'
        }
      });

      if (response.data.success) {
        setPosts(prevPosts => prevPosts.map(post => {
          if (post.id === postId) {
            const currentReaction = post.userReaction;
            const newReaction = currentReaction === type ? null : type;
            
            return {
              ...post,
              likes: response.data.likes,
              dislikes: response.data.dislikes,
              userReaction: newReaction
            };
          }
          return post;
        }));
      }
    } catch (error) {
      console.error('Error reacting to post:', error);
    }
  };

  const handleCommentReaction = async (commentId: number, type: 'like' | 'dislike', postId: number) => {
    try {
      const response = await axios.post(`${BASE_URL}/api/groups/comments/react`, {
        commentId,
        type
      }, {
        withCredentials: true,
        headers: {
          'Content-Type': 'application/json'
        }
      });

      if (response.data.success) {
        setPosts(prevPosts => prevPosts.map(post => {
          if (post.id === postId && post.comments) {
            return {
              ...post,
              comments: post.comments.map(comment => {
                if (comment.id === commentId) {
                  const currentReaction = comment.userReaction;
                  const newReaction = currentReaction === type ? null : type;
                  
                  return {
                    ...comment,
                    likes: response.data.likes,
                    dislikes: response.data.dislikes,
                    userReaction: newReaction
                  };
                }
                return comment;
              })
            };
          }
          return post;
        }));
      }
    } catch (error) {
      console.error('Error reacting to comment:', error);
    }
  };

  const handleLeaveGroup = async () => {
    if (!selectedGroup) return;
    
    setIsLeavingGroup(true);
    setLeaveError('');
    
    try {
      const response = await axios.post(`${BASE_URL}/api/groups/leave`, {
        groupId: selectedGroup.id
      }, {
        withCredentials: true
      });
      
      if (response.data.success) {
        // Close the modal
        setIsLeaveModalOpen(false);
        
        // Use toast instead of alert to avoid blocking UI
        showSuccess(`You have left the group "${selectedGroup.title}"`);
        
        // Calculate the new member count
        const newMemberCount = selectedGroup.members - 1;
        
        // Dispatch a custom event for member count update
        const memberCountUpdateEvent = new CustomEvent('memberCountUpdated', {
          detail: {
            groupId: selectedGroup.id,
            memberCount: newMemberCount,
            action: 'left'
          }
        });
        window.dispatchEvent(memberCountUpdateEvent);
        
        // Immediately update the UI for better user experience
        // Remove the group from the list
        setGroups(prevGroups => {
          if (!prevGroups) return prevGroups;
          return prevGroups.filter(g => g.id !== selectedGroup.id);
        });
        
        // Clear selected group
        setSelectedGroup(null);
        
        // Immediately redirect to the groups page
        router.push('/group');
        
        // Fetch groups to ensure the list is up-to-date
        setTimeout(() => {
          fetchGroups();
        }, 100);
        
        // The WebSocket will handle notifying other users
      } else {
        setLeaveError(response.data.error || 'Failed to leave group');
      }
    } catch (err: any) {
      console.error('Error leaving group:', err);
      setLeaveError(err.response?.data?.error || 'An error occurred while leaving the group');
    } finally {
      setIsLeavingGroup(false);
    }
  };

  const handleDeleteGroup = async () => {
    if (!selectedGroup) return;
    
    setIsDeletingGroup(true);
    setDeleteError('');
    
    try {
      const response = await axios.post(`${BASE_URL}/api/groups/delete`, {
        groupId: selectedGroup.id
      }, {
        withCredentials: true,
        headers: {
          'Content-Type': 'application/json'
        }
      });
      
      if (response.data.success) {
        // Close the modal
        setIsDeleteModalOpen(false);
        
        // Show a toast notification for the user who deleted the group
        showSuccess('Group deleted successfully');
        
        // Clear the selected group
        setSelectedGroup(null);
        
        // Remove the group from the groups list for immediate UI update
        setGroups(prevGroups => {
          if (!prevGroups) return prevGroups;
          return prevGroups.filter(g => g.id !== selectedGroup.id);
        });
        
        // Immediately redirect to the groups page
        router.push('/group');
      } else {
        setDeleteError(response.data.error || 'Failed to delete group');
      }
    } catch (err: any) {
      console.error('Error deleting group:', err);
      if (err.response) {
        setDeleteError(err.response.data?.error || `Server error: ${err.response.status}`);
      } else if (err.request) {
        setDeleteError('No response received from server');
      } else {
        setDeleteError(`Error: ${err.message}`);
      }
    } finally {
      setIsDeletingGroup(false);
    }
  };

  const handleKickMember = async (memberId: number) => {
    if (!selectedGroup) return;
    
    console.log("Attempting to kick member:", memberId, "from group:", selectedGroup.id);
    setIsKickingMember(true);
    setKickError('');
    
    try {
      const response = await axios.post(`${BASE_URL}/api/groups/kick-member`, {
        groupId: selectedGroup.id,
        memberId: memberId
      }, {
        withCredentials: true,
        headers: {
          'Content-Type': 'application/json'
        }
      });
      
      console.log("Kick member API response:", response.data);
      if (response.data.success) {
        // Show a toast notification
        showSuccess(`Member kicked successfully`);
        
        // Refresh the members list
        fetchMembers();
        
        // Calculate the new member count
        const newMemberCount = selectedGroup.members - 1;
        
        // Update the group member count in the UI
        setSelectedGroup(prev => {
          if (prev) {
            return { ...prev, members: newMemberCount };
          }
          return prev;
        });
        
        // Also update the groups list to reflect the member count change
        setGroups(prevGroups => {
          if (!prevGroups) return prevGroups;
          
          return prevGroups.map(g => 
            g.id === selectedGroup.id ? { ...g, members: newMemberCount } : g
          );
        });
        
        // Dispatch a custom event for member count update
        const memberCountUpdateEvent = new CustomEvent('memberCountUpdated', {
          detail: {
            groupId: selectedGroup.id,
            memberCount: newMemberCount,
            action: 'kicked'
          }
        });
        window.dispatchEvent(memberCountUpdateEvent);
      } else {
        setKickError(response.data.error || 'Failed to kick member');
      }
    } catch (err: any) {
      console.error('Error kicking member:', err);
      if (err.response) {
        console.error('Error response:', err.response);
        setKickError(err.response.data?.error || `Server error: ${err.response.status}`);
      } else if (err.request) {
        console.error('Error request:', err.request);
        setKickError('No response received from server');
      } else {
        setKickError(`Error: ${err.message}`);
      }
    } finally {
      setIsKickingMember(false);
    }
  };

  const handleCloseAccessDeniedModal = () => {
    setShowAccessDeniedModal(false);
    router.push('/group');
  };

  // Handle group events from WebSocket
  const handleGroupEvent = (data: any) => {
    const { eventType } = data.content;
    
    console.log('Group event received:', eventType, data.content);
    
    switch (eventType) {
      case 'newGroup':
        // Add the new group to the list if it's not already there
        const newGroup = data.content.group;
        
        // Set isMember to false if the group was created by someone else
        if (newGroup.creatorId !== currentUserId) {
          newGroup.isMember = false;
        }
        
        setGroups(prevGroups => {
          if (!prevGroups) return [newGroup];
          
          // Check if group already exists
          const exists = prevGroups.some(g => g.id === newGroup.id);
          if (exists) return prevGroups;
          
          return [...prevGroups, newGroup];
        });
        break;
        
      case 'groupUpdated':
        // Update the group in the list
        const updatedGroup = data.content.group;
        setGroups(prevGroups => {
          if (!prevGroups) return prevGroups;
          
          return prevGroups.map(g => 
            g.id === updatedGroup.id ? { ...g, ...updatedGroup } : g
          );
        });
        
        // If this is the currently selected group, update it
        if (selectedGroup && selectedGroup.id === updatedGroup.id) {
          setSelectedGroup(prev => ({ ...prev!, ...updatedGroup }));
        }
        break;
        
      case 'memberLeft':
        const leftGroupId = parseInt(data.content.groupId);
        const leftUserId = parseInt(data.content.userId);
        const userNickname = data.content.userNickname;
        const memberCountAfterLeave = data.content.memberCount || null;
        
        const isCurrentUser = currentUserId !== null && Number(currentUserId) === leftUserId;
        
        // If the current user is the one who left
        if (isCurrentUser) {
          // Use toast instead of alert to avoid blocking UI
          showSuccess(`You have left the group "${data.content.groupTitle}"`);
          
          // Remove the group from the list
          setGroups(prevGroups => {
            if (!prevGroups) return prevGroups;
            return prevGroups.filter(g => g.id !== leftGroupId);
          });
          
          // If this is the currently selected group, clear the selection
          if (selectedGroup && selectedGroup.id === leftGroupId) {
            setSelectedGroup(null);
            
            // Immediately redirect to groups page
            router.push('/group');
          }
          
          // Fetch groups to ensure the list is up-to-date
          setTimeout(() => {
            fetchGroups();
          }, 100);
          
          // The WebSocket will handle notifying other users
        } 
        // If another user left the group
        else {
          // If this affects the currently selected group, refresh members
          if (selectedGroup && selectedGroup.id === leftGroupId) {
            // Show a toast notification
            showSuccess(`${userNickname} has left the group`);
            
            // Refresh members list
            fetchMembers();
            
            // Update the group member count in the UI
            setSelectedGroup(prev => {
              if (prev && prev.id === leftGroupId) {
                return { ...prev, members: memberCountAfterLeave !== null ? memberCountAfterLeave : prev.members - 1 };
              }
              return prev;
            });
          }
          
          // Also update the groups list to reflect the member count change
          setGroups(prevGroups => {
            if (!prevGroups) return prevGroups;
            
            return prevGroups.map(g => 
              g.id === leftGroupId ? { 
                ...g, 
                members: memberCountAfterLeave !== null ? memberCountAfterLeave : g.members - 1 
              } : g
            );
          });
          
          // Dispatch a custom event for member count update (for cross-tab synchronization)
          if (memberCountAfterLeave !== null) {
            const memberCountUpdateEvent = new CustomEvent('memberCountUpdated', {
              detail: {
                groupId: leftGroupId,
                memberCount: memberCountAfterLeave,
                action: 'left'
              }
            });
            window.dispatchEvent(memberCountUpdateEvent);
          }
        }
        break;
        
      case 'groupDeleted':
        // Check if the deleted group matches the current URL parameter
        const urlParams = new URLSearchParams(window.location.search);
        const urlGroupId = urlParams.get('id');
        const isCurrentUrlGroup = urlGroupId !== null && parseInt(urlGroupId) === data.content.groupId;
        
        // If the deleted group is the currently selected group or matches the URL parameter, clear the selection and redirect
        if ((selectedGroup && selectedGroup.id === data.content.groupId) || isCurrentUrlGroup) {
          setSelectedGroup(null);
          
          // Use toast instead of alert to avoid blocking UI
          showError(`The group "${data.content.groupTitle}" has been deleted by ${data.content.creatorNickname}`);
          
          // Immediately redirect to the groups page
          router.push('/group');
          
          // Force a reload if needed to ensure clean state
          setTimeout(() => {
            if (window.location.pathname === '/group' && window.location.search.includes('id=')) {
              window.location.href = '/group';
            }
          }, 100);
        } else {
          // Show a toast notification for other groups being deleted
          showInfo(`Group "${data.content.groupTitle}" has been deleted`);
        }
        
        // Remove the group from the groups list
        setGroups(prevGroups => {
          if (!prevGroups) return prevGroups;
          
          return prevGroups.filter(g => g.id !== data.content.groupId);
        });
        break;
        
      case 'memberKicked':
        const kickedGroupId = parseInt(data.content.groupId);
        const kickedUserId = parseInt(data.content.userId);
        const kickedUserNickname = data.content.userNickname;
        const isCurrentUserKicked = currentUserId !== null && Number(currentUserId) === kickedUserId;
        
        // Check if the kicked group matches the current URL parameter
        const kickUrlParams = new URLSearchParams(window.location.search);
        const kickUrlGroupId = kickUrlParams.get('id');
        const isCurrentKickUrlGroup = kickUrlGroupId !== null && parseInt(kickUrlGroupId) === kickedGroupId;
        
        // If the current user is the one who was kicked
        if (isCurrentUserKicked) {
          // Use toast instead of alert to avoid blocking UI
          showError(`You have been kicked from the group "${data.content.groupTitle}"`);
          
          // Remove the group from the groups list
          setGroups(prevGroups => {
            if (!prevGroups) return prevGroups;
            return prevGroups.filter(g => g.id !== kickedGroupId);
          });
          
          // Clear the selected group if it's the one the user was kicked from
          if (selectedGroup && selectedGroup.id === kickedGroupId) {
            setSelectedGroup(null);
          }
          
          // Immediately redirect to the groups page
          router.push('/group');
          
          // Force a reload if needed to ensure clean state
          setTimeout(() => {
            if (window.location.pathname === '/group' && window.location.search.includes('id=') && isCurrentKickUrlGroup) {
              window.location.href = '/group';
            }
          }, 100);
          
          // Fetch all groups to ensure the list is up-to-date after redirection
          setTimeout(() => {
            fetchGroups();
          }, 100);
          
          // The WebSocket will handle notifying other users
        } 
        // If another user was kicked
        else {
          // If this affects the currently selected group, refresh members
          if (selectedGroup && selectedGroup.id === kickedGroupId) {
            // Show a toast notification
            showInfo(`${kickedUserNickname} has been kicked from the group`);
            
            // Refresh members list
            fetchMembers();
            
            // Update the group member count in the UI
            setSelectedGroup(prev => {
              if (prev && prev.id === kickedGroupId) {
                return { ...prev, members: prev.members - 1 };
              }
              return prev;
            });
          }
          
          // Also update the groups list to reflect the member count change
          setGroups(prevGroups => {
            if (!prevGroups) return prevGroups;
            
            return prevGroups.map(g => 
              g.id === kickedGroupId ? { ...g, members: g.members - 1 } : g
            );
          });
        }
        break;
        
      default:
        console.log('Unknown group event type:', eventType);
    }
  };

  // Handle notification events from WebSocket
  const handleNotification = (data: any) => {
    const { type } = data.content;
    
    // Function to clean notification messages by removing text inside brackets
    const cleanNotificationMessage = (message: string): string => {
      // Remove patterns like (variableName:value) or (variableName:value,anotherName:value)
      return message.replace(/\s*\([^)]*?\)/g, '');
    };
    
    // Dispatch a custom event for the notification component to update
    const notificationEvent = new CustomEvent('newNotification', { detail: data.content });
    window.dispatchEvent(notificationEvent);
    
    switch (type) {
      case "invitationAccepted":
        // Someone accepted your invitation to join a group
        showSuccess(cleanNotificationMessage(data.content.message));
        
        // Update the group member count in the UI
        const invitationAcceptedGroupId = data.content.groupId;
        const memberCountAfterAccept = data.content.memberCount || 0;
        
        // If this affects the currently selected group, refresh members
        if (selectedGroup && selectedGroup.id === invitationAcceptedGroupId) {
          // Refresh members list
          fetchMembers();
          
          // Update the group member count in the UI
          setSelectedGroup(prev => {
            if (prev) {
              return { ...prev, members: memberCountAfterAccept };
            }
            return prev;
          });
        }
        
        // Also update the groups list to reflect the member count change
        setGroups(prevGroups => {
          if (!prevGroups) return prevGroups;
          
          return prevGroups.map(g => 
            g.id === invitationAcceptedGroupId ? { ...g, members: memberCountAfterAccept } : g
          );
        });
        break;
        
      case "invitationRejected":
        // Someone rejected your invitation to join a group
        showInfo(cleanNotificationMessage(data.content.message));
        break;
        
      case "joinedGroup":
        // You have joined a group (confirmation after accepting an invitation)
        showSuccess(cleanNotificationMessage(data.content.message));
        
        // Get the group ID and member count
        const joinedGroupId = data.content.groupId;
        const joinedGroupMemberCount = data.content.memberCount || 0;
        
        // Update groups list to include the newly joined group
        setGroups(prevGroups => {
          if (!prevGroups) return prevGroups;
          
          // Check if the group is already in the list
          const groupExists = prevGroups.some(g => g.id === joinedGroupId);
          
          if (groupExists) {
            // Update the existing group to show the user is now a member
            return prevGroups.map(g => 
              g.id === joinedGroupId ? { ...g, isMember: true, members: joinedGroupMemberCount } : g
            );
          } else {
            // Fetch the group details to add it to the list
            fetch(`${BASE_URL}/api/groups/${joinedGroupId}`, {
              credentials: 'include'
            })
            .then(res => res.json())
            .then(data => {
              if (data.success) {
                setGroups(prevGroups => {
                  if (!prevGroups) return [data.group];
                  return [...prevGroups, data.group];
                });
              }
            })
            .catch(err => console.error('Error fetching group details:', err));
            
            return prevGroups;
          }
        });
        
        // If this is the currently selected group, update it
        if (selectedGroup && selectedGroup.id === joinedGroupId) {
          setSelectedGroup(prev => {
            if (prev) {
              return { ...prev, isMember: true, members: joinedGroupMemberCount };
            }
            return prev;
          });
        }
        break;
        
      case "joinRequestAccepted":
        // User's request to join a group has been accepted
        showSuccess(cleanNotificationMessage(data.content.message));
        
        // Add the group to the user's groups list if not already there
        const acceptedGroupId = data.content.groupId;
        const memberCount = data.content.memberCount || 0;
        
        // Immediately update the UI to show the user is a member
        setGroups(prevGroups => {
          if (!prevGroups) return prevGroups;
          
          return prevGroups.map(g => 
            g.id === acceptedGroupId ? { ...g, isMember: true, members: memberCount } : g
          );
        });
        
        // If this is the currently selected group, update it too
        if (selectedGroup && selectedGroup.id === acceptedGroupId) {
          setSelectedGroup(prev => {
            if (prev) {
              return { ...prev, isMember: true, members: memberCount };
            }
            return prev;
          });
          
          // Force a re-render of the group UI
          const forceUpdateEvent = new Event('forceGroupUIUpdate');
          window.dispatchEvent(forceUpdateEvent);
        }
        
        // Fetch the group details to ensure we have the latest data
        fetch(`${BASE_URL}/api/groups/${acceptedGroupId}`, {
          credentials: 'include',
          headers: {
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            'Pragma': 'no-cache'
          }
        })
        .then(res => res.json())
        .then(groupData => {
          if (groupData.success) {
            // Update the groups list with complete data
            setGroups(prevGroups => {
              if (!prevGroups) return [groupData.group];
              
              // Check if group already exists
              const exists = prevGroups.some(g => g.id === groupData.group.id);
              if (exists) {
                // Update the existing group to show the user is now a member
                return prevGroups.map(g => 
                  g.id === groupData.group.id ? { ...g, isMember: true, ...groupData.group } : g
                );
              }
              
              return [...prevGroups, groupData.group];
            });
            
            // If this is the currently selected group, update it with complete data
            if (selectedGroup && selectedGroup.id === acceptedGroupId) {
              setSelectedGroup(prev => {
                if (prev) {
                  return { ...prev, isMember: true, ...groupData.group };
                }
                return prev;
              });
              
              // Force a re-render of the group UI again after data is fetched
              const forceUpdateEvent = new Event('forceGroupUIUpdate');
              window.dispatchEvent(forceUpdateEvent);
            }
          }
        })
        .catch(err => console.error('Error fetching group details:', err));
        
        break;
        
      case "memberJoined":
        // A new member has joined a group the user is in
        showSuccess(cleanNotificationMessage(data.content.message));
        
        // Get the accurate member count from the notification
        const memberJoinedGroupId = data.content.groupId;
        const memberJoinedNewCount = data.content.memberCount || 0;
        
        // If this affects the currently selected group, refresh members
        if (selectedGroup && selectedGroup.id === memberJoinedGroupId) {
          // Refresh members list
          fetchMembers();
          
          // Update the group member count in the UI with the exact count from the server
          setSelectedGroup(prev => {
            if (prev && prev.id === memberJoinedGroupId) {
              return { ...prev, members: memberJoinedNewCount };
            }
            return prev;
          });
        }
        
        // Also update the groups list to reflect the member count change with the exact count
        setGroups(prevGroups => {
          if (!prevGroups) return prevGroups;
          
          return prevGroups.map(g => 
            g.id === memberJoinedGroupId ? { ...g, members: memberJoinedNewCount } : g
          );
        });
        break;
        
      case 'groupInvitation':
        // Show a notification for the invitation
        showSuccess(cleanNotificationMessage(data.content.message));
        
        // Dispatch a custom event to refresh the invitations list
        const refreshEvent = new CustomEvent('refreshInvitations');
        window.dispatchEvent(refreshEvent);
        break;
        
      case 'group_event':
        // Show a notification for the new event
        // Removed alert to prevent popup
        
        // If the user is viewing the group that received the event, refresh the events
        if (selectedGroup && selectedGroup.id === data.content.groupId) {
          // This will trigger a refresh of the events component
          const event = new CustomEvent('refreshGroupEvents', { detail: { groupId: data.content.groupId } });
          window.dispatchEvent(event);
        }
        
        // Show a toast notification
        showSuccess(`New event: ${data.content.eventTitle} in ${data.content.groupTitle}`);
        break;
        
      default:
        console.log('Unknown notification type:', type);
    }
  };

  // Handle group post events from WebSocket
  const handleGroupPostEvent = (data: any) => {
    // If we receive a post event for the current group, refresh posts
    if (selectedGroup && data.content.groupId === selectedGroup.id) {
      // No need to fetch posts here as the GroupPosts component will handle the updates
      // Just update the post count for UI indicators if needed
      if (data.content.eventType === 'newPost') {
        setPostCount(prev => prev + 1);
      }
    }
  };

  // Handler for member count updates (kicks, leaves, etc.)
  const handleMemberCountUpdated = (event: CustomEvent) => {
    const { groupId, memberCount, action } = event.detail;
    
    console.log('Member count updated event:', event.detail);
    
    // Update groups list with the new member count
    setGroups(prevGroups => {
      if (!prevGroups) return prevGroups;
      
      return prevGroups.map(g => 
        g.id === groupId ? { ...g, members: memberCount } : g
      );
    });
    
    // If this is the currently selected group, update it too
    if (selectedGroup && selectedGroup.id === groupId) {
      setSelectedGroup(prev => {
        if (prev) {
          return { ...prev, members: memberCount };
        }
        return prev;
      });
    }
  };

  return (
    <div key={renderKey} className="container mx-auto px-4 py-8">
      {/* Access Denied Modal */}
      <Modal 
        isOpen={showAccessDeniedModal} 
        onClose={handleCloseAccessDeniedModal}
      >
        <ModalContent>
          <ModalHeader className="flex gap-1">
            <ExclamationCircleIcon className="w-6 h-6 text-danger" />
            {accessDeniedReason === 'not_member' ? 'You Are Not a Member of This Group' : 
             accessDeniedReason === 'left' ? 'You Have Left This Group' : 
             'You Have Been Removed From This Group'}
          </ModalHeader>
        <ModalBody>
          {accessDeniedReason === 'not_member' ? (
            <>
              <p>You must be a member of the group to view this page.</p>
              <p>Please request to join the group first.</p>
            </>
          ) : accessDeniedReason === 'left' ? (
            <>
              <p>You have left this group and no longer have access to its content.</p>
              <p>You can request to join again if you wish to rejoin.</p>
            </>
          ) : (
            <>
              <p>You have been removed from this group by the admin.</p>
              <p>You no longer have access to the group content.</p>
            </>
          )}
        </ModalBody>
        <ModalFooter>
          <Button 
            color="primary" 
            onPress={handleCloseAccessDeniedModal}
          >
            Back to Groups
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>

      {/* Leave Group Confirmation Modal */}
      <Modal 
        isOpen={isLeaveModalOpen} 
        onClose={() => setIsLeaveModalOpen(false)}
      >
        <ModalContent>
          <ModalHeader className="flex gap-1">
            <ArrowRightStartOnRectangleIcon className="w-6 h-6 text-warning" />
            Leave Group
          </ModalHeader>
          <ModalBody>
            <p>Are you sure you want to leave this group?</p>
            {leaveError && (
              <div className="text-danger mt-2">{leaveError}</div>
            )}
          </ModalBody>
          <ModalFooter>
            <Button 
              color="default" 
              variant="light"
              onPress={() => setIsLeaveModalOpen(false)}
            >
              Cancel
            </Button>
            <Button 
              color="danger" 
              onPress={handleLeaveGroup}
              isLoading={isLeavingGroup}
            >
              Leave Group
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      {/* Delete Group Confirmation Modal */}
      <Modal 
        isOpen={isDeleteModalOpen} 
        onClose={() => setIsDeleteModalOpen(false)}
      >
        <ModalContent>
          <ModalHeader className="flex gap-1">
            <ExclamationCircleIcon className="w-6 h-6 text-danger" />
            Delete Group
          </ModalHeader>
          <ModalBody>
            <p>Are you sure you want to delete this group?</p>
            {deleteError && (
              <div className="text-danger mt-2">{deleteError}</div>
            )}
          </ModalBody>
          <ModalFooter>
            <Button 
              color="default" 
              variant="light"
              onPress={() => setIsDeleteModalOpen(false)}
            >
              Cancel
            </Button>
            <Button 
              color="danger" 
              onPress={handleDeleteGroup}
              isLoading={isDeletingGroup}
            >
              Delete Group
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      {selectedGroup ? (
        <div className="space-y-6">
          {/* Group Header */}
          <div className="flex flex-col gap-2">
            <div className="flex justify-between items-center">
              <div className="flex items-center gap-2">
                <button 
                  onClick={() => {
                    setSelectedGroup(null);
                    router.push('/group');
                  }}
                  className="text-primary hover:text-primary-dark flex items-center gap-1"
                >
                  ← Back to Groups
                </button>
                <h1 className="text-2xl font-bold">{selectedGroup.title}</h1>
              </div>
              <div className="flex gap-2">
                <LogoutButton 
                  className="font-medium p-0 inline-flex items-center justify-center bg-transparent hover:bg-transparent shadow-none border-0"
                  showTooltip={false}
                  onBeforeLogout={() => {
                    // Close WebSocket connection if it exists
                    if (socket && socket.readyState === WebSocket.OPEN) {
                      socket.close();
                    }
                  }}
                >
                  Logout
                </LogoutButton>
                {currentUserId && selectedGroup && currentUserId === selectedGroup.creatorId ? (
                  <Button
                    color="danger"
                    variant="light"
                    startContent={<ExclamationCircleIcon className="h-5 w-5" />}
                    onPress={() => setIsDeleteModalOpen(true)}
                  >
                    Delete Group
                  </Button>
                ) : (
                  <Button
                    color="danger"
                    variant="light"
                    startContent={<ArrowRightStartOnRectangleIcon className="h-5 w-5" />}
                    onPress={() => setIsLeaveModalOpen(true)}
                  >
                    Leave Group
                  </Button>
                )}
              </div>
            </div>
            <p className="text-gray-500">{selectedGroup.description}</p>
            <div className="flex items-center gap-2 text-sm text-gray-500">
              <span className="flex items-center gap-1">
                <UserGroupIcon className="w-4 h-4" />
                {selectedGroup.members} members
              </span>
              <span>•</span>
              <span>Created on {new Date(selectedGroup.createdAt).toLocaleDateString()}</span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-2">
            <Button
              color="primary"
              startContent={<PlusIcon className="w-4 h-4" />}
              onPress={() => setIsPostModalOpen(true)}
            >
              Create Post
            </Button>
            <Button
              color="primary"
              variant="bordered"
              startContent={<UserGroupIcon className="w-4 h-4" />}
              onPress={() => setIsEventModalOpen(true)}
            >
              Create Event
            </Button>
            <Button
              color="primary"
              variant="bordered"
              startContent={<ChatBubbleLeftIcon className="w-4 h-4" />}
              onPress={() => handleOpenChat(selectedGroup.id)}
            >
              Open Chat
            </Button>
            {selectedGroup && !selectedGroup.isMember && (
              <Button
                color={requestedGroups.includes(selectedGroup.id) ? "success" : "primary"}
                variant="flat"
                size="sm"
                onPress={(e) => {
                  if (!requestedGroups.includes(selectedGroup.id)) {
                    handleJoinRequest(selectedGroup.id);
                  }
                }}
              >
                {requestedGroups.includes(selectedGroup.id) ? "Requested" : "Request to Join"}
              </Button>
            )}
          </div>

          {/* Join Requests - Only visible to group creator */}
          {selectedGroup && selectedGroup.creatorId === currentUserId && (
            <GroupJoinRequests 
              groupId={selectedGroup.id} 
              onRequestHandled={() => {
                fetchGroups()
                fetchMembers()
              }}
            />
          )}

          {/* Members Section */}
          <Card>
            <CardBody>
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-lg font-bold">Members</h2>
                {selectedGroup.isMember && (
                  <Button
                    color="primary"
                    variant="light"
                    startContent={<UserPlusIcon className="w-4 h-4" />}
                    onPress={() => setShowAddMember(true)}
                  >
                    Invite Members
                  </Button>
                )}
              </div>
              {members.length === 0 ? (
                <div className="text-gray-500">No members yet</div>
              ) : (
                <div className="space-y-3">
                  {members.map(member => (
                    <div key={member.id} className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        {member.avatar ? (
                          <div 
                            className="w-10 h-10 rounded-full overflow-hidden border-2 border-gray-200 cursor-pointer"
                            onClick={() => router.push(`/profile/${member.id}`)}
                          >
                            <img 
                              src={member.avatar.startsWith('http') ? member.avatar : 
                                  member.avatar.startsWith('/') ? `${BASE_URL}${member.avatar}` : 
                                  `${BASE_URL}/uploads/avatars/${member.avatar}`} 
                              alt={`${member.nickname}'s avatar`} 
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                // Log the error for debugging
                                console.error(`Failed to load avatar for ${member.nickname}:`, member.avatar);
                                // Fallback to initial if image fails to load
                                e.currentTarget.style.display = 'none';
                                const parent = e.currentTarget.parentElement;
                                if (parent) {
                                  parent.innerHTML = `
                                    <div class="w-full h-full bg-gray-200 flex items-center justify-center">
                                      <span class="text-gray-600 text-sm font-medium">
                                        ${member.nickname.charAt(0).toUpperCase()}
                                      </span>
                                    </div>
                                  `;
                                }
                              }}
                            />
                          </div>
                        ) : (
                          <div 
                            className="w-10 h-10 rounded-full bg-gray-200 flex items-center justify-center border-2 border-gray-200 cursor-pointer"
                            onClick={() => router.push(`/profile/${member.id}`)}
                          >
                            <span className="text-gray-600 text-base font-medium">
                              {member.nickname.charAt(0).toUpperCase()}
                            </span>
                          </div>
                        )}
                        <div 
                          className="cursor-pointer hover:text-primary transition-colors"
                          onClick={() => router.push(`/profile/${member.id}`)}
                        >
                          <p className="font-medium">{member.nickname}</p>
                          <p className="text-xs text-gray-400 mt-1">{member.role}</p>
                        </div>
                      </div>
                      {/* Show kick button only if current user is the creator and member is not the creator */}
                      {selectedGroup && 
                       currentUserId === selectedGroup.creatorId && 
                       member.role !== 'creator' && (
                        <Button 
                          color="danger" 
                          size="sm" 
                          variant="flat"
                          isLoading={isKickingMember}
                          onPress={() => handleKickMember(member.id)}
                        >
                          Kick
                        </Button>
                      )}
                    </div>
                  ))}
                  {kickError && (
                    <div className="text-red-500 text-sm mt-2">{kickError}</div>
                  )}
                </div>
              )}
            </CardBody>
          </Card>

          {/* Events Section */}
          <div className="mt-4">
            <div className="flex justify-between items-center mb-2">
              <h2 className="text-xl font-bold flex items-center">
                <CalendarIcon className="h-5 w-5 mr-2" />
                Events
              </h2>
            </div>
            <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg p-4">
              <GroupEvents groupId={selectedGroup.id} refreshTrigger={refreshEvents} socket={socket} />
            </div>
          </div>

          {/* Posts Section */}
          <Card className="mt-4">
            <CardBody>
              {selectedGroup && (
                <div className="space-y-4">
                  <GroupPosts 
                    posts={posts} 
                    currentUserId={currentUserId} 
                    onPostsChange={fetchPosts}
                    groupId={selectedGroup.id}
                    socket={socket}
                  />
                  <CreatePostModal
                    isOpen={isPostModalOpen}
                    onClose={handlePostModalClose}
                    groupId={selectedGroup.id}
                    onPostCreated={fetchPosts}
                    socket={socket}
                  />
                </div>
              )}
            </CardBody>
          </Card>
        </div>
      ) : (
        <>
          <div className="flex justify-between items-center mb-6">
            <h1 className="text-2xl font-bold">Groups</h1>
            <div className="flex items-center gap-4">
              <LogoutButton 
                className="font-medium p-0 inline-flex items-center justify-center bg-transparent hover:bg-transparent shadow-none border-0"
                showTooltip={false}
                onBeforeLogout={() => {
                  // Close WebSocket connection if it exists
                  if (socket && socket.readyState === WebSocket.OPEN) {
                    socket.close();
                  }
                }}
              >
                Logout
              </LogoutButton>
              <Button 
                color="primary" 
                onPress={() => setIsOpen(true)}
                startContent={<PlusIcon className="w-5 h-5" />}
              >
                Create Group
              </Button>
            </div>
          </div>

          {/* Group Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mt-4">
            {isLoading ? (
              <div className="col-span-full text-center py-8">Loading groups...</div>
            ) : groups === null ? (
              <div className="col-span-full text-center py-8">No groups yet</div>
            ) : groups.length === 0 ? (
              <div className="col-span-full text-center py-8">No groups found. Create one to get started!</div>
            ) : (
              groups.map((group) => (
                <Card 
                  key={group.id} 
                  className="w-full cursor-pointer hover:shadow-lg transition-shadow"
                  isPressable
                  onClick={() => handleGroupSelection(group)}
                >
                  <CardBody>
                    <div className="flex justify-between items-start mb-4">
                      <div>
                        <h3 className="text-lg font-semibold">{group.title}</h3>
                        <p className="text-sm text-gray-500">{group.description}</p>
                        <p className="text-xs text-gray-400 mt-1">{group.members} members</p>
                      </div>
                    </div>
                    {!group.isMember && (
                      <Button
                        color={requestedGroups.includes(group.id) ? "success" : "primary"}
                        variant="flat"
                        size="sm"
                        onPress={(e) => {
                          if (!requestedGroups.includes(group.id)) {
                            handleJoinRequest(group.id);
                          }
                        }}
                      >
                        {requestedGroups.includes(group.id) ? "Requested" : "Request to Join"}
                      </Button>
                    )}
                  </CardBody>
                </Card>
              ))
            )}
          </div>
        </>
      )}

      {/* Create Group Modal */}
      <Modal isOpen={isOpen} onClose={onClose}>
        <ModalContent>
          <form onSubmit={handleCreateGroup}>
            <ModalHeader>Create Group</ModalHeader>
            <ModalBody>
              {error && (
                <div className="text-red-500 mb-4">{error}</div>
              )}
              <div className="space-y-4">
                <Input
                  label="Title"
                  value={newGroup.title}
                  onChange={(e) => setNewGroup({ ...newGroup, title: e.target.value })}
                  required
                />
                <Input
                  label="Description"
                  value={newGroup.description}
                  onChange={(e) => setNewGroup({ ...newGroup, description: e.target.value })}
                />
              </div>
            </ModalBody>
            <ModalFooter>
              <Button color="danger" variant="light" onPress={onClose}>
                Cancel
              </Button>
              <Button color="primary" type="submit">
                Create
              </Button>
            </ModalFooter>
          </form>
        </ModalContent>
      </Modal>

      {/* Create Event Modal */}
      {selectedGroup && (
        <CreateEventModal
          isOpen={isEventModalOpen}
          onClose={() => setIsEventModalOpen(false)}
          groupId={selectedGroup.id}
          onEventCreated={() => setRefreshEvents(prev => prev + 1)}
        />
      )}

      {/* Create Post Modal */}
      {selectedGroup && (
        <CreatePostModal
          isOpen={isPostModalOpen}
          onClose={handlePostModalClose}
          groupId={selectedGroup.id}
          onPostCreated={fetchPosts}
          socket={socket}
        />
      )}

      {/* Add Member Modal */}
      {selectedGroup && (
        <AddMemberModal
          isOpen={showAddMember}
          onClose={() => setShowAddMember(false)}
          groupId={selectedGroup.id}
          onMemberAdded={() => {
            fetchMembers();
            fetchGroups();
            setShowAddMember(false);
          }}
        />
      )}
    </div>
  )
}