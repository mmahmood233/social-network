'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import CreatePostModal from '../components/CreatePostModal'

export default function Home() {
  const [users, setUsers] = useState([])
  const [selectedSection, setSelectedSection] = useState('My feed')
  const [isCreatePostModalOpen, setIsCreatePostModalOpen] = useState(false)
  const router = useRouter()

  useEffect(() => {
    // Fetch users for the right sidebar
    console.log('Fetching users...')
    fetch('http://localhost:8800/api/userlist')
      .then(res => {
        console.log('Response status:', res.status)
        return res.json()
      })
      .then(data => {
        console.log('Received data:', data)
        if (data.success) {
          console.log('Setting users:', data.users)
          setUsers(data.users)
        } else {
          console.error('Error fetching users:', data.error)
        }
      })
      .catch(err => console.error('Error fetching users:', err))
  }, [])

  const sections = ['My feed', 'Group', 'Chat']

  return (
    <div className="min-h-screen bg-gray-100">
      <header className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex">
              <div className="flex-shrink-0 flex items-center">
                <Link href="/" className="text-orange-500 text-2xl font-bold">
                  Home
                </Link>
              </div>
            </div>
            <div className="flex items-center space-x-4">
              <button className="p-2">
                <svg className="h-6 w-6 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </button>
              <button 
                className="p-2"
                onClick={() => setIsCreatePostModalOpen(true)}
              >
                <svg className="h-6 w-6 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
              </button>
              <button className="p-2">
                <svg className="h-6 w-6 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex">
          {/* Main content area */}
          <div className="flex-1 mr-8">
            <nav className="flex space-x-8 mb-8">
              {sections.map((section) => (
                <button
                  key={section}
                  onClick={() => {
                    setSelectedSection(section)
                    if (section === 'Chat') {
                      router.push('/chat')
                    }
                  }}
                  className={`px-3 py-2 rounded-md text-sm font-medium ${
                    selectedSection === section
                      ? 'bg-orange-500 text-white'
                      : 'text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  {section}
                </button>
              ))}
            </nav>

            <div className="bg-white rounded-lg shadow p-6">
              {/* Content will be loaded based on selected section */}
              <div className="space-y-4">
                {selectedSection === 'My feed' && (
                  <div className="text-gray-600">
                    Your feed content will appear here
                  </div>
                )}
                {selectedSection === 'Group' && (
                  <div className="text-gray-600">
                    Your groups will appear here
                  </div>
                )}
                {selectedSection === 'Chat' && (
                  <div className="text-gray-600">
                    Your chats will appear here
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* User list sidebar */}
          <div className="w-64">
            <div className="bg-white rounded-lg shadow p-6">
              <h2 className="text-lg font-semibold mb-4">Users</h2>
              <div className="space-y-4">
                {users.map((user: any) => (
                  <div key={user.userId} className="flex items-center space-x-3">
                    <div className={`w-2 h-2 rounded-full ${user.status === 'online' ? 'bg-green-500' : 'bg-gray-300'}`} />
                    <span className="text-gray-700">{user.nickName}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>

      <CreatePostModal 
        isOpen={isCreatePostModalOpen}
        onClose={() => setIsCreatePostModalOpen(false)}
      />
    </div>
  )
}
