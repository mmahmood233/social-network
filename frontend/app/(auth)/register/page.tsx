'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Input, Button, Card, CardBody, CardHeader, Link, Select, SelectItem } from "@nextui-org/react"
import { EyeFilledIcon } from "../login/EyeFilledIcon"
import { EyeSlashFilledIcon } from "../login/EyeSlashFilledIcon"

// Current time from the server
const CURRENT_TIME = new Date('2025-02-26T23:39:41+03:00')

// Calculate min and max dates for the date input
const MAX_DATE = new Date(CURRENT_TIME)
MAX_DATE.setFullYear(MAX_DATE.getFullYear() - 16)
const MIN_DATE = new Date(CURRENT_TIME)
MIN_DATE.setFullYear(MIN_DATE.getFullYear() - 130)

const calculateAge = (birthDate: string): number => {
  const birth = new Date(birthDate)
  let age = CURRENT_TIME.getFullYear() - birth.getFullYear()
  const monthDiff = CURRENT_TIME.getMonth() - birth.getMonth()
  
  if (monthDiff < 0 || (monthDiff === 0 && CURRENT_TIME.getDate() < birth.getDate())) {
    age--
  }
  
  return age
}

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
  const [dateError, setDateError] = useState('')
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

  const handleDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedDate = new Date(e.target.value)
    const age = calculateAge(e.target.value)
    
    if (age < 16) {
      setDateError('You must be older than 16 years old to register')
    } else if (age > 130) {
      setDateError('Please enter a valid date of birth')
    } else {
      setDateError('')
    }
    
    setFormData({
      ...formData,
      dateOfBirth: e.target.value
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
    
    // Validate password match
    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match')
      setIsLoading(false)
      return
    }

    // Validate required fields
    if (!formData.dateOfBirth || !formData.gender || 
        !formData.firstname || !formData.lastname || !formData.email || !formData.password) {
      setError('Please fill in all required fields')
      setIsLoading(false)
      return
    }

    // Validate age
    const age = calculateAge(formData.dateOfBirth)
    if (age < 16) {
      setError('You must be older than 16 years old to register')
      setIsLoading(false)
      return
    }
    if (age > 130) {
      setError('Please enter a valid date of birth')
      setIsLoading(false)
      return
    }

    // If nickname is empty, use email username as nickname
    const dataToSend = { ...formData }
    if (!dataToSend.nickname.trim()) {
      dataToSend.nickname = formData.email.split('@')[0]
    }

    try {
      const formDataToSend = new FormData()
      Object.entries(dataToSend).forEach(([key, value]) => {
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
                label="Nickname (optional)"
                name="nickname"
                placeholder="Choose a unique nickname"
                value={formData.nickname}
                onChange={handleChange}
                variant="bordered"
              />
              <Input
                type="date"
                label="Date of Birth"
                name="dateOfBirth"
                value={formData.dateOfBirth}
                onChange={handleDateChange}
                isRequired
                variant="bordered"
                max={MAX_DATE.toISOString().split('T')[0]}
                min={MIN_DATE.toISOString().split('T')[0]}
                errorMessage={dateError}
                isInvalid={!!dateError}
                classNames={{
                  label: "text-gray-600",
                  input: ["bg-transparent"],
                  innerWrapper: "bg-transparent",
                  inputWrapper: ["shadow-sm", "bg-default-100", "hover:bg-default-200", "focus-within:!bg-default-100"],
                }}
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
