# social-network

A social network with a Go backend, a Next.js frontend and live updates over WebSockets. It was a team project at Reboot01.

![Home feed with posts and online users](docs/screenshots/feed.png)

## Features

- **Profiles**: public or private, with follow requests for private accounts
- **Posts**: images, comments, likes and dislikes, and a privacy level that decides who can see each post
- **Groups**: invitations, join requests, group posts, and events that members respond to
- **Chat**: private and group messages in real time, with unread counts
- **Notifications**: follow requests, group invitations and events

## Stack

- **Backend**: Go, SQLite with migrations, WebSockets
- **Frontend**: Next.js 15, React, TypeScript, Tailwind CSS
- **Setup**: Docker Compose

## Run it

With Docker:

```bash
git clone https://github.com/mmahmood233/social-network.git
cd social-network
docker compose up --build
```

Without Docker, use two terminals:

```bash
# Backend, from the project root (needs a C compiler for SQLite)
go run .

# Frontend
cd frontend
npm install --legacy-peer-deps
npm run dev
```

The site is at http://localhost:3000 and the API at http://localhost:8080. The database is created and migrated on first start.

## How it is organised

```
main.go              starts the server and runs the migrations
backend/routes/      API routes
backend/pkg/         posts, groups, follows, chat, sessions, database
backend/websocket/   real-time messages
frontend/app/        pages
frontend/contexts/   shared state for sockets, chat and unread messages
```

## Team

mmahmood233, [IALANSARI7](https://github.com/IALANSARI7), [aalsaati](https://github.com/aalsaati), walaa and wamohamed.
