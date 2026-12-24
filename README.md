# College Document Management System

A full-stack web application where students request official college documents and authorities process them through role-based workflows.

## Tech Stack

- **Frontend:** React.js + Vite + Tailwind CSS
- **Backend:** Node.js + Express.js
- **Database:** MongoDB with Mongoose
- **Cache:** Upstash Redis (optional; dashboard/feed and authenticated-user reads use a 30-second cache)
- **Auth:** JWT + bcrypt
- **PDF:** pdfkit
- **Deployment:** Render (frontend and backend as separate services)

## Folder Structure

```
client/   # React frontend
server/   # Express backend
```

## Features

- JWT signup/login with role-based access
- Public signup always creates Student accounts
- Admin-only user creation and dynamic role management
- Seeded system roles: Student, HOD, Registrar, Finance, Admin, Faculty, Chief Librarian, Chief Warden
- Admins can create additional custom roles such as Dean, Librarian, or Placement Officer
- Student dashboard with sidebar, request form, and active request status tracking
- Student Document Vault for approved/generated documents and PDF downloads
- Authority dashboards with sidebar, assigned request list, approve/reject and comments
- Sequential approval workflows with per-request stage history
- Routing logic:
  - Bonafide → Registrar → Admin
  - LOR → Faculty → HOD
  - NOC → HOD
  - No Dues → Chief Librarian → Chief Warden → Finance → Admin
  - Fee Structure → Finance → Admin
- Dynamic PDF generation for fully approved requests only

## Local Setup

### 1) Backend

```bash
cd server
cp .env.example .env
npm install
npm run dev
```

### 2) Frontend

```bash
cd client
npm install
npm run dev
```

Create `client/.env`:

```env
VITE_API_URL=http://localhost:5000/api
```

## API Endpoints

### Auth

- `POST /api/auth/signup`
- `POST /api/auth/login`
- `GET /api/auth/me`

### Admin

- `GET /api/admin/roles` (admin)
- `POST /api/admin/roles` (admin creates a custom role)
- `PATCH /api/admin/roles/:id` (admin renames non-system roles)
- `DELETE /api/admin/roles/:id` (admin deletes unused non-system roles)
- `GET /api/admin/users` (admin)
- `POST /api/admin/users` (admin creates a user with any existing role)
- `PATCH /api/admin/users/:id/role` (admin assigns any existing role)

### Requests

- `POST /api/requests` (student)
- `GET /api/requests/my` (student)
- `GET /api/requests/vault` (student approved documents)
- `GET /api/requests/assigned` (authority)
- `PATCH /api/requests/:id/status` (authority)
- `GET /api/requests/:id/pdf` (approved only)

## Role Management

Roles are stored in MongoDB in a dedicated `roles` collection with a human-readable `name`, normalized unique `key`, and `isSystem` flag. On server startup, the system seeds the following roles:

- Student
- Faculty
- HOD
- Registrar
- Chief Librarian
- Chief Warden
- Finance
- Admin

System roles are protected from rename/delete in the Admin Dashboard, while custom roles can be created, renamed, deleted when unused, and assigned to users.

## Render Deployment

### Backend (Web Service)

1. Create a new Web Service from your GitHub repo.
2. Root directory: `server`
3. Build command: `npm install`
4. Start command: `npm start`
5. Environment variables:
   - `MONGO_URI`
   - `JWT_SECRET`
   - `CLIENT_URL` (your frontend origin; `http://localhost:5173` is also allowed for local development)
   - `ADMIN_EMAIL` and `ADMIN_PASSWORD` for the initial admin seed when no admin exists
   - `ADMIN_NAME` and `ADMIN_DEPARTMENT` (optional)
   - `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` (optional; both required to enable Redis caching)
   - `PORT` (Render sets this automatically)

### Frontend (Static Site)

1. Create a new Static Site from the same repo.
2. Root directory: `client`
3. Build command: `npm install && npm run build`
4. Publish directory: `dist`
5. Environment variable:
   - `VITE_API_URL` = your Render backend URL + `/api`

The client also adds `/api` when `VITE_API_URL` is set to the backend origin without a path.

## Production Notes

- Use strong JWT secret in production.
- Public signup is restricted to Student accounts; use Admin user management for all role creation and assignment.
- Set `ADMIN_EMAIL` and a strong `ADMIN_PASSWORD` during first deployment to seed or promote the initial admin account, then rotate/remove the seed password from the runtime environment after confirming access.
- Add email notification service and audit logs for enterprise-grade usage.
- Add request input validation and rate limiting for hardened deployment.
