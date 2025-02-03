'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function ProfilePage() {
  const router = useRouter();
  const [userData, setUserData] = useState({
    userID: 0,
    nickName: '',
    dateOfBirth: '',
    gender: '',
    firstName: '',
    lastName: '',
    email: '',
    aboutMe: '',
    profileVisibility: ''
  });
  const [error, setError] = useState('');

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      router.push('/login');
      return;
    }
    fetchUserProfile();
  }, []);

  const fetchUserProfile = async () => {
    try {
      const response = await fetch('http://localhost:8080/api/user/profile', {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        },
      });

      if (response.ok) {
        const data = await response.json();
        setUserData({
          userID: data.profile.userID,
          nickName: data.profile.nickname,
          dateOfBirth: data.profile.age,
          gender: data.profile.gender,
          firstName: data.profile.firstName,
          lastName: data.profile.lastName,
          email: data.profile.email,
          aboutMe: data.profile.aboutMe,
          profileVisibility: data.profile.profileVisibility
        });
      } else {
        const data = await response.json();
        setError(data.message || 'Failed to load profile');
      }
    } catch (err) {
      setError('Error loading profile data');
    }
  };

  return (
    <div className="max-w-4xl mx-auto p-6">
      <div className="bg-white shadow rounded-lg p-6">
        <h1 className="text-2xl font-bold mb-6">My Profile</h1>

        <div className="grid grid-cols-2 gap-6">
          <div>
            <h2 className="text-lg font-semibold mb-4">Personal Information</h2>
            <div className="space-y-3">
              <p><span className="font-medium">Nickname:</span> {userData.nickName}</p>
              <p><span className="font-medium">First Name:</span> {userData.firstName}</p>
              <p><span className="font-medium">Last Name:</span> {userData.lastName}</p>
              <p><span className="font-medium">Email:</span> {userData.email}</p>
            </div>
          </div>
          
          <div>
            <h2 className="text-lg font-semibold mb-4">Additional Information</h2>
            <div className="space-y-3">
              <p><span className="font-medium">Date of Birth:</span> {userData.dateOfBirth}</p>
              <p><span className="font-medium">Gender:</span> {userData.gender}</p>
              <p><span className="font-medium">About Me:</span> {userData.aboutMe}</p>
              <p><span className="font-medium">Profile Visibility:</span> {userData.profileVisibility}</p>
            </div>
          </div>
        </div>

        {error && (
          <div className="mt-4 bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded">
            {error}
          </div>
        )}
      </div>
    </div>
  );
}
