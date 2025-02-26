'use client';

import { useState, useEffect } from 'react';
import { Card, CardBody, Spinner, Button } from "@nextui-org/react";
import { ArrowLeftIcon } from "@heroicons/react/24/outline";
import { useRouter } from 'next/navigation';
import axios from 'axios';
import GroupEvents from '../../components/GroupEvents';
import React from 'react';

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';

interface Group {
  id: number;
  title: string;
  description: string;
}

export default function GroupEventsPage({ params }: { params: { id: string } }) {
  const router = useRouter();
  const [group, setGroup] = useState<Group | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  // Add debugging for params
  console.log('Events page params:', params);
  
  // Ensure we have a valid groupId
  const groupId = params && params.id ? parseInt(params.id) : NaN;
  console.log('Parsed groupId:', groupId);

  useEffect(() => {
    if (isNaN(groupId)) {
      console.error('Invalid group ID in params:', params);
      setError('Invalid group ID');
      setLoading(false);
      return;
    }

    fetchGroup();
  }, [groupId]);

  const fetchGroup = async () => {
    try {
      setLoading(true);
      console.log(`Fetching group with ID: ${groupId}`);
      
      const response = await axios.get(`${BASE_URL}/api/groups/${groupId}`, {
        withCredentials: true
      });

      console.log('Group API response:', response.data);
      
      if (response.data.success) {
        setGroup(response.data.group);
      } else {
        console.error('API returned error:', response.data.error);
        setError(response.data.error || 'Failed to fetch group');
      }
    } catch (err) {
      console.error('Error fetching group:', err);
      setError('Failed to fetch group details. Please try again.');
      
      // Fallback: If we can't get the group details, at least show the events
      // This ensures users can still see events even if group details fail to load
    } finally {
      setLoading(false);
    }
  };

  const handleRefresh = () => {
    setRefreshTrigger(prev => prev + 1);
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-screen">
        <Spinner size="lg" />
      </div>
    );
  }

  // Even if we have an error fetching group details, we can still show events
  return (
    <div className="p-4">
      <Button 
        variant="light" 
        startContent={<ArrowLeftIcon className="h-4 w-4" />}
        onPress={() => router.push('/group')}
        className="mb-4"
      >
        Back to Groups
      </Button>
      
      {error && (
        <Card className="mb-4">
          <CardBody>
            <p className="text-danger">{error}</p>
            <p className="text-sm mt-2">Showing events for this group anyway.</p>
          </CardBody>
        </Card>
      )}
      
      {group ? (
        <>
          <h1 className="text-2xl font-bold mb-4">{group.title} - Events</h1>
          <p className="text-gray-600 mb-6">{group.description}</p>
        </>
      ) : (
        <h1 className="text-2xl font-bold mb-4">Group Events</h1>
      )}
      
      <div className="mb-6">
        <Button 
          color="primary" 
          onPress={handleRefresh}
          className="mb-4"
        >
          Refresh Events
        </Button>
        <GroupEvents groupId={groupId} refreshTrigger={refreshTrigger} />
      </div>
    </div>
  );
}
