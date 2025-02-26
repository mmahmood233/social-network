'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Input, Button, Card, CardBody, CardHeader, Link } from "@nextui-org/react"
import { EyeFilledIcon } from "./EyeFilledIcon"
import { EyeSlashFilledIcon } from "./EyeSlashFilledIcon"

export default function LoginPage() {
  const router = useRouter()
  const [formData, setFormData] = useState({
    email: '',
    password: '',
  })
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setError('')

    // Validate inputs
    if (!formData.email.trim() || !formData.password.trim()) {
      setError('Please fill in all fields')
      setIsLoading(false)
      return
    }

    try {
      const response = await fetch('http://localhost:8080/api/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',  // Important for cookies
        body: JSON.stringify({
          username: formData.email,  // Backend expects username
          password: formData.password
        }),
      })

      const data = await response.json()
      if (response.ok && data.success) {
        router.push('/')  // Navigate to home page
      } else {
        // Show specific error from backend or a default message
        const errorMessage = data.error || 'Invalid email/username or password'
        setError(errorMessage)
        // Clear password field on error
        setFormData(prev => ({
          ...prev,
          password: ''
        }))
      }
    } catch (err) {
      setError('An error occurred. Please try again later.')
      // Clear password field on error
      setFormData(prev => ({
        ...prev,
        password: ''
      }))
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-gradient-to-br from-blue-100 to-white p-4">
      <Card className="w-full max-w-md shadow-lg">
        <CardHeader className="flex flex-col gap-1 items-center pt-8 pb-4">
          <h1 className="text-2xl font-bold text-blue-600">Welcome Back!</h1>
          <p className="text-sm text-gray-500">Please sign in to continue</p>
        </CardHeader>
        <CardBody className="px-6 py-4">
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <Input
              type="text"
              name="email"
              label="Email or Username"
              placeholder="Enter your email or username"
              value={formData.email}
              onChange={handleChange}
              isRequired
              variant="bordered"
              radius="sm"
              classNames={{
                label: "text-gray-600",
                input: ["bg-transparent"],
                innerWrapper: "bg-transparent",
                inputWrapper: ["shadow-sm", "bg-default-100", "hover:bg-default-200", "focus-within:!bg-default-100"],
              }}
            />
            <Input
              label="Password"
              name="password"
              placeholder="Enter your password"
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
              radius="sm"
              classNames={{
                label: "text-gray-600",
                input: ["bg-transparent"],
                innerWrapper: "bg-transparent",
                inputWrapper: ["shadow-sm", "bg-default-100", "hover:bg-default-200", "focus-within:!bg-default-100"],
              }}
            />
            {error && (
              <div className="text-red-500 text-sm mt-2 p-2 bg-red-50 rounded-lg border border-red-200">
                {error}
              </div>
            )}
            <Button
              type="submit"
              color="primary"
              isLoading={isLoading}
              className="w-full font-semibold bg-blue-600 hover:bg-blue-700"
              size="lg"
              radius="sm"
            >
              Sign In
            </Button>
            <div className="flex justify-center items-center gap-2 pt-2">
              <span className="text-gray-500">Don't have an account?</span>
              <Link href="/register" className="text-blue-600 font-medium">
                Sign up
              </Link>
            </div>
          </form>
        </CardBody>
      </Card>
    </div>
  )
}
