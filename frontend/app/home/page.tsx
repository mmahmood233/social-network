'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import axios from 'axios'

const BASE_URL = 'http://localhost:8080'

export default function Home() {
  const [users, setUsers] = useState([])
  const [selectedSection, setSelectedSection] = useState('My feed')
  const [currentUserId, setCurrentUserId] = useState<number | null>(null)
  const router = useRouter()

  const fetchUsers = async () => {
    try {
      const response = await axios.get(`${BASE_URL}/api/userlist`, {
        withCredentials: true
      });
      if (response.data && response.data.users) {
        setUsers(response.data.users);
      }
    } catch (err) {
      console.error('Error fetching users:', err);
    }
  };

  useEffect(() => {
    const checkAuth = async () => {
      try {
        const response = await axios.get<{userId: number}>(`${BASE_URL}/api/user`, {
          withCredentials: true
        });
        
        if (response.data && response.data.userId) {
          setCurrentUserId(response.data.userId);
          fetchUsers();
        } else {
          router.push('/login');
        }
      } catch (err) {
        console.error('Authentication error:', err);
        router.push('/login');
      }
    };

    checkAuth();
  }, [router]);

  const handleLogout = async () => {
    try {
      await axios.post(`${BASE_URL}/api/logout`, {}, { withCredentials: true });
      router.push('/login');
    } catch (err) {
      console.error('Logout error:', err);
    }
  };

  return (
    <div className="min-h-screen bg-gray-100 flex">
      {/* Left Sidebar */}
      <div className="w-64 bg-white shadow-sm">
        <div className="p-4">
          <h1 className="text-xl font-bold mb-8">Social Network</h1>
          <nav className="space-y-6">
            <Link href="/" className="flex items-center space-x-3 text-gray-700 hover:text-orange-500">
              <span className="text-orange-500">🏠</span>
              <span>Home</span>
            </Link>
            <Link href="/search" className="flex items-center space-x-3 text-gray-700 hover:text-orange-500">
              <span className="text-blue-500">🔍</span>
              <span>Search</span>
            </Link>
            <Link href="/chat" className="flex items-center space-x-3 text-gray-700 hover:text-orange-500">
              <span>💬</span>
              <span>Messages</span>
            </Link>
            <Link href="/notifications" className="flex items-center space-x-3 text-gray-700 hover:text-orange-500">
              <span className="text-red-500">❤️</span>
              <span>Notifications</span>
            </Link>
            <Link href="/create" className="flex items-center space-x-3 text-gray-700 hover:text-orange-500">
              <span className="text-purple-500">➕</span>
              <span>Create</span>
            </Link>
            <Link href="/profile" className="flex items-center space-x-3 text-gray-700 hover:text-orange-500">
              <span className="text-purple-900">👤</span>
              <span>Profile</span>
            </Link>
            <button 
              onClick={handleLogout}
              className="flex items-center space-x-3 text-gray-700 hover:text-orange-500 w-full text-left"
            >
              <span className="text-orange-900">📱</span>
              <span>Logout</span>
            </button>
          </nav>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1">
        <main className="py-6">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            {/* Content Area */}
            <div className="flex">
              {/* Feed Content */}
              <div className="flex-grow">
                <div className="bg-white rounded-lg p-6 shadow-sm">
                  <p className="text-gray-600">Your feed content will appear here</p>
                </div>
              </div>

              {/* Right Sidebar - User List */}
              <div className="ml-4 w-64">
                <div className="bg-white rounded-lg p-4 shadow-sm">
                  <h2 className="text-lg font-semibold mb-4">Users</h2>
                  <div className="space-y-4">
                    {users.map((user: any) => (
                      <div key={user.userId} className="flex items-center space-x-3">
                        <div className="w-8 h-8 rounded-full bg-gray-200"></div>
                        <span className="text-sm font-medium text-gray-700">
                          {user.nickName || user.firstName}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}