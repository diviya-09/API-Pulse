# API Pulse

Automated web service uptime, latency, and SSL health monitor.

## Stack
- **Server:** Node.js, Express, MongoDB/Mongoose, JWT, node-cron, Axios, Nodemailer
- **Client:** React, Vite, Tailwind CSS, Recharts, Lucide
- **Ports:** API `5000`, web `5173`

## Features
- JWT authentication and one-click demo access
- Endpoint monitoring with HTTP status, latency, keyword checks, and TLS certificate expiry
- Two-strike failure detection with delayed confirmation to reduce alert noise
- Incident creation/resolution and optional email alerts
- Historical ping telemetry and a public status page
- Demo seed data for five example services

## Requirements
Node.js 18+, npm, and MongoDB 6+ (local or hosted).

## Run locally
1. Clone the repository and open it in your terminal.
2. Start MongoDB.
3. Backend:
   ```bash
   cd server
   cp .env.example .env
   npm install
   npm run dev
   ```
4. Frontend, in a second terminal:
   ```bash
   cd client
   npm install
   npm run dev
   ```
5. Open http://localhost:5173. Use **Demo Access** to explore immediately.

Set `MONGO_URI`, a long random `JWT_SECRET`, and optional SMTP variables in `server/.env`. Never commit `.env`.

## API
- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/demo`
- `GET /api/endpoints`, `POST /api/endpoints`, `DELETE /api/endpoints/:id`
- `POST /api/endpoints/:id/ping`, `GET /api/endpoints/:id/telemetry`
- `GET /api/public/status` (public)

## Architecture
The React client calls the Express REST API through Vite's `/api` proxy. Express authenticates protected routes with JWT, persists users/endpoints/ping logs/incidents in MongoDB, and starts a minute-based monitoring worker. The worker probes endpoints, evaluates keyword and TLS health, records telemetry, and opens/resolves incidents. Email notifications are sent only when SMTP is configured.

## Production notes
Use HTTPS, a strong secret manager-backed JWT secret, MongoDB authentication/network restrictions, SMTP credentials, rate limiting, request logging, and a process supervisor. Run one scheduler instance per deployment (or use a distributed lock) to avoid duplicate probes.
