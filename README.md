# Social Network Application

A modern, real-time social networking platform built with Go and Next.js. This application features real-time messaging, user profiles, posts, comments, and more.

## Features

- **Real-time Chat**: Private and group messaging with instant delivery
- **User Authentication**: Secure login and registration system
- **User Profiles**: Customizable profiles with avatars and personal information
- **Posts and Comments**: Create, like, and comment on posts
- **Follow System**: Follow other users and see their content
- **Real-time Status**: See when users are online/offline
- **Responsive Design**: Works on desktop and mobile devices

## Technology Stack

### Backend
- **Go**: Server-side language
- **SQLite**: Database for storing user data, posts, and messages
- **WebSockets**: For real-time communication

### Frontend
- **Next.js**: React framework for building the user interface
- **TypeScript**: For type-safe code
- **Tailwind CSS**: For styling

## Getting Started

### Prerequisites

- Docker and Docker Compose
- Git

### Installation

1. Clone the repository:
   ```bash
   git clone https://github.com/yourusername/social-network.git
   cd social-network
   ```

2. Start the application using Docker Compose:
   ```bash
   docker-compose up --build
   ```

3. Access the application:
   - Frontend: http://localhost:3000
   - Backend API: http://localhost:8080

## Project Structure

```
social-network/
├── backend/               # Go backend code
│   ├── pkg/               # Backend packages
│   │   ├── auth/          # Authentication logic
│   │   ├── common/        # Shared types and utilities
│   │   ├── db/            # Database operations
│   │   ├── events/        # Event broadcasting
│   │   ├── session/       # Session management
│   │   └── user/          # User-related functionality
│   ├── routes/            # API routes
│   ├── websocket/         # WebSocket handling
│   └── Dockerfile         # Backend Docker configuration
├── frontend/              # Next.js frontend code
│   ├── app/               # Next.js app directory
│   │   ├── auth/          # Authentication pages
│   │   ├── chat/          # Chat interface
│   │   ├── components/    # Reusable components
│   │   ├── home/          # Home page
│   │   └── profile/       # User profiles
│   └── Dockerfile         # Frontend Docker configuration
├── uploads/               # User uploads (avatars, images)
├── docker-compose.yml     # Docker Compose configuration
└── README.md              # Project documentation
```

## Development

### Running Locally (Without Docker)

#### Backend
1. Navigate to the backend directory:
   ```bash
   cd backend
   ```

2. Run the Go server:
   ```bash
   go run main.go
   ```

#### Frontend
1. Navigate to the frontend directory:
   ```bash
   cd frontend
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Start the development server:
   ```bash
   npm run dev
   ```

## Docker Deployment

The application is containerized using Docker, with separate containers for the backend and frontend.

### Backend Container
- Built from Go Alpine image
- Exposes port 8080 for API and WebSocket communication
- Mounts volumes for database and uploads to persist data

### Frontend Container
- Built from Node Alpine image
- Exposes port 3000 for serving the frontend
- Configured to communicate with the backend container

### Docker Compose

The `docker-compose.yml` file orchestrates both containers:

```yaml
version: '3.8'

services:
  backend:
    build:
      context: ./backend
      dockerfile: Dockerfile
    container_name: social-network-backend
    ports:
      - "8080:8080"
    volumes:
      - ./forum.db:/app/forum.db
      - ./uploads:/app/uploads
    networks:
      - social-network
    restart: unless-stopped

  frontend:
    build:
      context: ./frontend
      dockerfile: Dockerfile
    container_name: social-network-frontend
    ports:
      - "3000:3000"
    depends_on:
      - backend
    environment:
      - NEXT_PUBLIC_API_URL=http://localhost:8080
    networks:
      - social-network
    restart: unless-stopped

networks:
  social-network:
    driver: bridge
```

## License

This project is licensed under the MIT License - see the LICENSE file for details.

## Acknowledgments

- Thanks to all contributors who have helped build this application
- Special thanks to the Go and Next.js communities for their excellent documentation and support
