'use client'

import { useState } from 'react'
import axios from 'axios'
import { toast } from 'react-hot-toast'

const BASE_URL = 'http://localhost:8080'

interface CreatePostModalProps {
  isOpen: boolean
  onClose: () => void
  onPostCreated?: () => void
  users?: any[]
}

export default function CreatePostModal({ isOpen, onClose, onPostCreated, users = [] }: CreatePostModalProps) {
  const [content, setContent] = useState('')
  const [image, setImage] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [privacy, setPrivacy] = useState<'public' | 'almost-private' | 'private'>('public')
  const [selectedFollowers, setSelectedFollowers] = useState<number[]>([])
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      setImage(file)
      const reader = new FileReader()
      reader.onloadend = () => {
        setPreview(reader.result as string)
      }
      reader.readAsDataURL(file)
    }
  }

  const resetForm = () => {
    setContent('')
    setImage(null)
    setPreview(null)
    setPrivacy('public')
    setSelectedFollowers([])
    setIsSubmitting(false)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!content.trim()) {
      toast.error('Please enter some content for your post')
      return
    }

    if (privacy === 'private' && selectedFollowers.length === 0) {
      toast.error('Please select at least one follower for a private post')
      return
    }

    setIsSubmitting(true)

    try {
      // First, create the post
      const postData = {
        postCont: content,
        privacyLevel: privacy,
        catCont: [], // Add empty categories array
        selectedFollowers: privacy === 'private' ? selectedFollowers : undefined
      }

      const response = await axios.post(
        `${BASE_URL}/api/posts/create`,
        postData,
        {
          withCredentials: true
        }
      )

      if (response.data.success && response.data.postId) {
        // If we have an image, upload it
        if (image) {
          const formData = new FormData()
          formData.append('image', image)
          formData.append('postId', response.data.postId.toString())

          try {
            const imageResponse = await axios.post(
              `${BASE_URL}/api/posts/upload-image`,
              formData,
              {
                withCredentials: true,
                headers: {
                  'Content-Type': 'multipart/form-data',
                },
              }
            )

            if (!imageResponse.data.success) {
              toast.error('Error uploading image: ' + imageResponse.data.error)
            }
          } catch (imageErr: any) {
            console.error('Error uploading image:', imageErr)
            toast.error('Failed to upload image: ' + (imageErr.response?.data?.error || imageErr.message))
          }
        }
        
        toast.success('Post created successfully!')
        resetForm()
        onClose()
        onPostCreated?.()
      } else {
        toast.error(response.data.error || 'Failed to create post')
      }
    } catch (error: any) {
      console.error('Error creating post:', error)
      toast.error('Failed to create post: ' + (error.response?.data?.error || error.message))
    } finally {
      setIsSubmitting(false)
    }
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg max-w-lg w-full p-6">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-semibold">Create Post</h2>
          <button 
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700"
            disabled={isSubmitting}
          >
            <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        
        <form onSubmit={handleSubmit}>
          <textarea
            className="w-full p-2 border rounded-lg mb-4 min-h-[100px] focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
            placeholder="What's on your mind?"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            disabled={isSubmitting}
          />
          
          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Privacy Settings
            </label>
            <select
              value={privacy}
              onChange={(e) => setPrivacy(e.target.value as any)}
              className="w-full p-2 border rounded-lg mb-2 focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
              disabled={isSubmitting}
            >
              <option value="public">Public - Everyone can see</option>
              <option value="almost-private">Almost Private - Only followers can see</option>
              <option value="private">Private - Selected followers only</option>
            </select>

            {privacy === 'private' && users.length > 0 && (
              <div className="mt-2 border rounded-lg p-2 max-h-32 overflow-y-auto">
                {users.map((user) => (
                  <label key={user.userId} className="flex items-center space-x-2 p-1 hover:bg-gray-50">
                    <input
                      type="checkbox"
                      checked={selectedFollowers.includes(user.userId)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedFollowers([...selectedFollowers, user.userId])
                        } else {
                          setSelectedFollowers(selectedFollowers.filter(id => id !== user.userId))
                        }
                      }}
                      disabled={isSubmitting}
                      className="text-orange-500 focus:ring-orange-500"
                    />
                    <span>{user.nickname || user.username}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
          
          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Add Image
            </label>
            <input
              type="file"
              accept="image/*"
              onChange={handleImageChange}
              disabled={isSubmitting}
              className="block w-full text-sm text-gray-500
                file:mr-4 file:py-2 file:px-4
                file:rounded-full file:border-0
                file:text-sm file:font-semibold
                file:bg-orange-50 file:text-orange-700
                hover:file:bg-orange-100
                disabled:opacity-50"
            />
            {preview && (
              <div className="mt-2 relative">
                <img src={preview} alt="Preview" className="max-h-48 rounded-lg" />
                <button
                  type="button"
                  onClick={() => {
                    setImage(null)
                    setPreview(null)
                  }}
                  className="absolute top-2 right-2 bg-red-500 text-white rounded-full p-1 hover:bg-red-600"
                  disabled={isSubmitting}
                >
                  <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            )}
          </div>
          
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !content.trim() || (privacy === 'private' && selectedFollowers.length === 0)}
              className="px-4 py-2 text-sm font-medium text-white bg-orange-500 rounded-lg hover:bg-orange-600 disabled:opacity-50 flex items-center space-x-2"
            >
              {isSubmitting ? (
                <>
                  <svg className="animate-spin h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  <span>Posting...</span>
                </>
              ) : (
                <span>Post</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
