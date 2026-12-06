# SCIS — Smart Civic Infrastructure Monitoring & Management System

Smart Civic Infrastructure System (SCIS) for Nagar Nigam Ghaziabad, combining a React frontend, an Express + MySQL backend API, and a Python BERT NLP microservice for automated complaint priority scoring.

## Project Structure

```text
SCIS-main/
├── package.json              # Root monorepo scripts (install, build, start)
├── render.yaml               # Render deployment blueprint
├── Dockerfile                # Production container image
├── backend/
│   ├── server.js             # Express API + production static frontend server
│   ├── bert_service.py       # Flask + BERT (bert-base-uncased) priority service
│   ├── requirements.txt      # Python dependencies for BERT service
│   ├── .env.example          # Environment variable template
│   ├── config/
│   │   ├── db.js             # MySQL connection pool + auto schema initialization
│   │   └── schema.sql        # Explicit MySQL database schema
│   ├── middleware/
│   │   └── authMiddleware.js # JWT verification middleware
│   ├── routes/
│   │   ├── auth.js           # Citizen register/login & authority login
│   │   ├── issues.js         # Issue CRUD, image uploads, email trigger
│   │   ├── bert.js           # Proxy to Python BERT microservice with fallback
│   │   └── email.js          # Nodemailer confirmation email helper
│   └── uploads/              # Uploaded issue photos
└── frontend/
    ├── public/               # Static HTML and icons
    └── src/
        ├── App.js            # Top-level app routing and auth state
        ├── IssueStore.js     # React context for issues + BERT + backend sync
        ├── components/       # Shared UI components (Sidebar)
        └── pages/            # Home, Auth, Dashboard, ReportIssue, MapView, AuthorityDashboard
```

## Quick Start (Local Development)

1. **Install dependencies:**
   ```bash
   npm run install:all
   ```
2. **Configure backend environment:**
   Copy `backend/.env.example` to `backend/.env` and update `DB_USER`, `DB_PASSWORD`, `DB_NAME`, and `JWT_SECRET`.
   The backend automatically creates the database (on localhost) and the `users` and `issues` tables on startup.
3. **Run the services:**
   - Backend API (port 5000): `npm run dev:backend`
   - Frontend dev server (port 3000): `npm run dev:frontend`
   - Optional BERT AI service (port 5001): `pip install -r backend/requirements.txt && npm run dev:bert`

## Production Build & Deployment

```bash
npm run install:all
npm run build
NODE_ENV=production npm start
```

When `frontend/build` exists, `backend/server.js` serves both the API (`/api/*`, `/uploads/*`) and the compiled React SPA on a single port (`PORT`, default `5000`).
