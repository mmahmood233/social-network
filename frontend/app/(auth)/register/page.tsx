'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Input, Button, Card, CardBody, CardHeader, Link, Select, SelectItem } from "@nextui-org/react"
import { EyeFilledIcon } from "../login/EyeFilledIcon"
import { EyeSlashFilledIcon } from "../login/EyeSlashFilledIcon"

export default function RegisterPage() {
  const router = useRouter()
  const [formData, setFormData] = useState({
    nickname: '',
    dateOfBirth: '',
    gender: '',
    firstname: '',
    lastname: '',
    email: '',
    password: '',
    confirmPassword: '',
    aboutMe: '',
    profileVisibility: 'public'
  })
  const [avatar, setAvatar] = useState<File | null>(null)
  const [avatarPreview, setAvatarPreview] = useState<string>('')
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isVisible, setIsVisible] = useState(false)

  const toggleVisibility = () => setIsVisible(!isVisible)

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    })
  }

  const handleSelectChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    })
  }

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        setError('Avatar file size must be less than 5MB')
        return
      }
      if (!file.type.startsWith('image/')) {
        setError('Please upload an image file')
        return
      }
      setAvatar(file)
      const reader = new FileReader()
      reader.onloadend = () => {
        setAvatarPreview(reader.result as string)
      }
      reader.readAsDataURL(file)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setError('')
    
    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match')
      setIsLoading(false)
      return
    }

    if (!formData.nickname || !formData.dateOfBirth || !formData.gender || 
        !formData.firstname || !formData.lastname || !formData.email || !formData.password) {
      setError('Please fill in all required fields')
      setIsLoading(false)
      return
    }

    try {
      const formDataToSend = new FormData()
      Object.entries(formData).forEach(([key, value]) => {
        if (key !== 'confirmPassword') {
          formDataToSend.append(
            key === 'dateOfBirth' ? 'date_of_birth' : 
            key === 'aboutMe' ? 'about_me' : 
            key === 'profileVisibility' ? 'profile_visibility' : 
            key, 
            value
          )
        }
      })

      if (avatar) {
        formDataToSend.append('avatar', avatar)
      }

      const response = await fetch('http://localhost:8080/api/register', {
        method: 'POST',
        body: formDataToSend,
      })

      const data = await response.json()
      
      if (data.success) {
        router.push('/login')
      } else {
        setError(data.error || 'Registration failed')
      }
    } catch (err) {
      console.error('Registration error:', err)
      setError('An error occurred during registration')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-screen p-4">
      <Card className="w-full max-w-2xl">
        <CardHeader className="flex flex-col gap-1 items-center">
          <h1 className="text-2xl font-bold">Create an Account</h1>
          <p className="text-sm text-default-500">Join our community today</p>
        </CardHeader>
        <CardBody>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                label="Nickname"
                name="nickname"
                placeholder="Choose a unique nickname"
                value={formData.nickname}
                onChange={handleChange}
                isRequired
                variant="bordered"
              />
              <Input
                type="date"
                label="Date of Birth"
                name="dateOfBirth"
                value={formData.dateOfBirth}
                onChange={handleChange}
                isRequired
                variant="bordered"
              />
              <Select 
                label="Gender" 
                name="gender"
                value={formData.gender}
                onChange={handleSelectChange}
                isRequired
                variant="bordered"
              >
                <SelectItem key="male" value="male">Male</SelectItem>
                <SelectItem key="female" value="female">Female</SelectItem>
                <SelectItem key="other" value="other">Other</SelectItem>
              </Select>
              <Input
                label="First Name"
                name="firstname"
                placeholder="Enter your first name"
                value={formData.firstname}
                onChange={handleChange}
                isRequired
                variant="bordered"
              />
              <Input
                label="Last Name"
                name="lastname"
                placeholder="Enter your last name"
                value={formData.lastname}
                onChange={handleChange}
                isRequired
                variant="bordered"
              />
              <Input
                type="email"
                label="Email"
                name="email"
                placeholder="Enter your email"
                value={formData.email}
                onChange={handleChange}
                isRequired
                variant="bordered"
              />
              <Input
                label="Password"
                name="password"
                placeholder="Choose a password"
                value={formData.password}
                onChange={handleChange}
                endContent={
                  <button className="focus:outline-none" type="button" onClick={toggleVisibility}>
                    {isVisible ? (
                      <EyeSlashFilledIcon className="text-2xl text-default-400 pointer-events-none" />
                    ) : (
                      <EyeFilledIcon className="text-2xl text-default-400 pointer-events-none" />
                    )}
                  </button>
                }
                type={isVisible ? "text" : "password"}
                isRequired
                variant="bordered"
              />
              <Input
                label="Confirm Password"
                name="confirmPassword"
                placeholder="Confirm your password"
                value={formData.confirmPassword}
                onChange={handleChange}
                type="password"
                isRequired
                variant="bordered"
              />
            </div>
            
            <Input
              type="file"
              label="Avatar"
              name="avatar"
              accept="image/*"
              onChange={handleAvatarChange}
              variant="bordered"
              description="Maximum file size: 5MB"
            />
            
            {avatarPreview && (
              <div className="w-24 h-24 rounded-full overflow-hidden">
                <img src={avatarPreview} alt="Avatar preview" className="w-full h-full object-cover" />
              </div>
            )}
            
            <Input
              label="About Me"
              name="aboutMe"
              placeholder="Tell us about yourself"
              value={formData.aboutMe}
              onChange={handleChange}
              variant="bordered"
            />
            
            <Select 
              label="Profile Visibility" 
              name="profileVisibility"
              value={formData.profileVisibility}
              onChange={handleSelectChange}
              variant="bordered"
            >
              <SelectItem key="public" value="public">Public</SelectItem>
              <SelectItem key="private" value="private">Private</SelectItem>
            </Select>

            {error && (
              <div className="text-red-500 text-sm">{error}</div>
            )}

            <Button
              type="submit"
              color="primary"
              isLoading={isLoading}
              className="w-full"
            >
              Create Account
            </Button>

            <div className="text-center text-sm">
              Already have an account?{' '}
              <Link href="/login" className="text-primary">
                Sign in
              </Link>
            </div>
          </form>
        </CardBody>
      </Card>
    </div>
  )
}
