'use client';

import { Button, Card } from "@nextui-org/react";
import { useRouter } from "next/navigation";
import { ChatBubbleLeftIcon, UserCircleIcon, ArrowRightOnRectangleIcon, UserPlusIcon, UserGroupIcon } from "@heroicons/react/24/outline";

export default function HomePage() {
  const router = useRouter();

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-100 to-white">
      <Card className="w-full max-w-md p-6 space-y-6">
        <h1 className="text-2xl font-bold text-center text-blue-600">Welcome to Social Network</h1>
        <div className="space-y-4">
          <Button 
            color="primary"
            size="lg"
            className="w-full"
            onClick={() => router.push('/chat')}
            startContent={<ChatBubbleLeftIcon className="w-5 h-5" />}
          >
            Go to Chat
          </Button>
          <Button 
            color="secondary"
            size="lg"
            className="w-full"
            onClick={() => router.push('/group')}
            startContent={<UserGroupIcon className="w-5 h-5" />}
          >
            Groups
          </Button>
          <Button 
            color="secondary"
            size="lg"
            className="w-full"
            onClick={() => router.push('/profile')}
            startContent={<UserCircleIcon className="w-5 h-5" />}
          >
            My Profile
          </Button>
          <Button 
            color="primary"
            variant="bordered"
            size="lg"
            className="w-full"
            onClick={() => router.push('/login')}
            startContent={<ArrowRightOnRectangleIcon className="w-5 h-5" />}
          >
            Login
          </Button>
          <Button 
            color="secondary"
            variant="bordered"
            size="lg"
            className="w-full"
            onClick={() => router.push('/register')}
            startContent={<UserPlusIcon className="w-5 h-5" />}
          >
            Register
          </Button>
        </div>
      </Card>
    </div>
  );
}