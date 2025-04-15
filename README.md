# Social Network Application with Docker

This project consists of a social network application with a Go backend and Next.js frontend, containerized using Docker.

## Docker Setup

The application is containerized using Docker with two main components:

1. **Backend Container**: Go application that handles server-side logic, database interactions, and WebSocket connections
2. **Frontend Container**: Next.js application that serves the client-side interface

## Prerequisites

- [Docker](https://www.docker.com/products/docker-desktop/) installed on your machine
- [Docker Compose](https://docs.docker.com/compose/install/) (usually included with Docker Desktop)

## Running the Application

1. Clone the repository
2. Navigate to the project root directory
3. Run the following command to build and start the containers:

```bash
docker-compose up -d
```

This will:
- Build the backend and frontend Docker images
- Start both containers
- Set up the necessary network between them
- Mount volumes for persistent data (database and uploads)

4. Access the application:
   - Frontend: http://localhost:3000
   - Backend API: http://localhost:8080

## Container Details

### Backend Container

- Based on Golang Alpine image
- Exposes port 8080
- Persists SQLite database and uploads through volume mounts
- Handles API requests, WebSocket connections, and database operations

### Frontend Container

- Based on Node.js Alpine image
- Exposes port 3000
- Serves the Next.js application
- Communicates with the backend via HTTP requests

## Stopping the Application

To stop the containers, run:

```bash
docker-compose down
```

## Rebuilding After Changes

If you make changes to the code, rebuild the containers with:

```bash
docker-compose up -d --build
```

## Viewing Logs

To view logs from the containers:

```bash
# All logs
docker-compose logs

# Backend logs
docker-compose logs backend

# Frontend logs
docker-compose logs frontend

# Follow logs in real-time
docker-compose logs -f
```
