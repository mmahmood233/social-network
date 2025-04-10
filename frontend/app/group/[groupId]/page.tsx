'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import axios from 'axios'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { CalendarIcon, UserPlusIcon, ChatBubbleLeftRightIcon, ArrowLeftIcon } from '@heroicons/react/24/outline'
import { CheckIcon, XMarkIcon } from '@heroicons/react/24/solid'

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080'

export default function GroupDetailsPage() {
  const params = useParams()
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [group, setGroup] = useState<any>(null)
  const [members, setMembers] = useState<any[]>([])
  const [events, setEvents] = useState<any[]>([])
  const [posts, setPosts] = useState<any[]>([])
  const [error, setError] = useState<string | null>(null)
  const [isCreator, setIsCreator] = useState(false)

  useEffect(() => {
    const fetchData = async () => {
      if (!params?.groupId) return
      
      try {
        setLoading(true)
        
        // First check if user is logged in
        try {
          const sessionResponse = await axios.get(`${BASE_URL}/api/session`, {
            withCredentials: true,
            headers: {
              'Content-Type': 'application/json',
              'Accept': 'application/json'
            }
          })
          
          if (!sessionResponse.data.loggedIn) {
            // Redirect to login if not logged in
            router.push('/login')
            return
          }
        } catch (sessionErr) {
          console.error('Session check failed:', sessionErr)
          // Continue anyway to see if the group details endpoint works
        }
        
        // Fetch group details
        const groupResponse = await axios.get(`${BASE_URL}/api/groups/${params.groupId}`, {
          withCredentials: true,
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json'
          }
        })
        
        console.log('Group response:', groupResponse.data)
        
        if (groupResponse.data.success) {
          setGroup(groupResponse.data.group)
          setIsCreator(groupResponse.data.group.isCreator)
          
          // Fetch members
          const membersResponse = await axios.get(`${BASE_URL}/api/groups/${params.groupId}/members`, {
            withCredentials: true,
            headers: {
              'Content-Type': 'application/json',
              'Accept': 'application/json'
            }
          })
          
          console.log('Members response:', membersResponse.data)
          
          if (membersResponse.data.success) {
            setMembers(membersResponse.data.members || [])
          }
          
          // Fetch posts
          const postsResponse = await axios.get(`${BASE_URL}/api/groups/posts?groupId=${params.groupId}`, {
            withCredentials: true,
            headers: {
              'Content-Type': 'application/json',
              'Accept': 'application/json'
            }
          })
          
          console.log('Posts response:', postsResponse.data)
          
          if (postsResponse.data.success) {
            setPosts(postsResponse.data.posts || [])
          }
          
          // Fetch events (if available)
          try {
            const eventsResponse = await axios.get(`${BASE_URL}/api/groups/${params.groupId}/events`, {
              withCredentials: true,
              headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json'
              }
            })
            
            console.log('Events response:', eventsResponse.data)
            
            if (eventsResponse.data.success) {
              setEvents(eventsResponse.data.events || [])
            }
          } catch (eventErr) {
            console.log('No events endpoint or error fetching events:', eventErr)
            // Events might not be implemented yet, so just continue
          }
        } else {
          setError(groupResponse.data.error || 'Failed to fetch group details')
        }
      } catch (err: any) {
        console.error('Error fetching data:', err)
        setError('Failed to fetch group details')
      } finally {
        setLoading(false)
      }
    }
    
    fetchData()
  }, [params])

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
      </div>
      
      {/* Action buttons */}
      <div className="flex space-x-2 mb-8">
        <Button className="bg-black text-white hover:bg-gray-800 flex items-center">
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          Create Post
        </Button>
        
        <Button variant="outline" className="border-gray-300 flex items-center">
          <CalendarIcon className="h-5 w-5 mr-2" />
          Create Event
        </Button>
        
        <Button variant="outline" className="border-gray-300 flex items-center">
          <ChatBubbleLeftRightIcon className="h-5 w-5 mr-2" />
          Open Chat
        </Button>
      </div>
      
      {/* Members section */}
      <div className="mb-8 bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="flex justify-between items-center p-4 border-b">
          <h2 className="font-semibold text-lg">Members</h2>
          {isCreator && (
            <Button variant="ghost" size="sm" className="text-blue-600 hover:text-blue-800 flex items-center">
              <UserPlusIcon className="h-4 w-4 mr-1" />
              Invite Members
            </Button>
          )}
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
                      {member.name.charAt(0).toUpperCase()}
                    </AvatarFallback>
                    {member.avatar && <AvatarImage src={member.avatar} />}
                  </Avatar>
                  <div>
                    <p className="font-medium">{member.name}</p>
                    <p className="text-xs text-gray-500">
                      {member.isCreator ? 'creator' : 'member'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      
      {/* Events section */}
      <div className="mb-8">
        <div className="flex items-center mb-4">
          <CalendarIcon className="h-5 w-5 mr-2 text-gray-700" />
          <h2 className="font-semibold text-lg">Events</h2>
        </div>
        
        {events.length === 0 ? (
          <p className="text-gray-500 py-4 border-t border-b">No upcoming events</p>
        ) : (
          <div className="space-y-4">
            {events.map((event) => (
              <div key={event.id} className="bg-white rounded-lg border border-gray-200 p-4">
                <h3 className="font-semibold">{event.title}</h3>
                <p className="text-sm text-gray-500 mb-2">Created by {event.creatorName}</p>
                <p className="mb-3">{event.description}</p>
                
                <div className="flex justify-between items-center">
                  <div className="flex space-x-4 text-sm">
                    <span className="flex items-center text-green-600">
                      <CheckIcon className="h-4 w-4 mr-1" />
                      {event.going || 0} going
                    </span>
                    <span className="flex items-center text-red-600">
                      <XMarkIcon className="h-4 w-4 mr-1" />
                      {event.notGoing || 0} not going
                    </span>
                  </div>
                  
                  <div className="bg-blue-100 text-blue-800 text-xs py-1 px-2 rounded-full">
                    {new Date(event.date).toLocaleString()}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      
      {/* Posts section */}
      <div>
        {posts.length === 0 ? (
          <div className="text-center py-8 bg-white rounded-lg border border-gray-200">
            <p className="text-gray-500">No posts in this group yet</p>
            <p className="text-sm text-gray-400 mt-1">Be the first to post something!</p>
          </div>
        ) : (
          <div className="space-y-4">
            {posts.map((post) => (
              <div key={post.id} className="bg-white rounded-lg border border-gray-200 p-4">
                <div className="flex items-start">
                  <Avatar className="h-10 w-10 mr-3">
                    <AvatarFallback className="bg-gray-200 text-gray-600">
                      {post.userName.charAt(0).toUpperCase()}
                    </AvatarFallback>
                    {post.userAvatar && <AvatarImage src={post.userAvatar} />}
                  </Avatar>
                  <div className="flex-1">
                    <div className="flex justify-between items-center">
                      <h3 className="font-semibold">{post.userName}</h3>
                      <span className="text-xs text-gray-500">
                        {new Date(post.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="mt-2">{post.content}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      
      {/* Logout and Leave Group buttons */}
      <div className="flex justify-end mt-8 space-x-4">
        <Button variant="outline" className="border-gray-300">Logout</Button>
        <Button variant="outline" className="border-red-300 text-red-600 hover:bg-red-50">Leave Group</Button>
      </div>
    </div>
  )
}
