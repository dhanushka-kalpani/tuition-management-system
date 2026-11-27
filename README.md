# Smart Tuition Class Management System

A web app for running a tuition class. The teacher manages students, marks, attendance, learning resources, assignments, the class schedule, fees and reports. Each student gets a portal for their own progress, attendance, assignments, resources, messages and payments.

| | |
|---|---|
| **Frontend** | React 18 · TypeScript · Vite · Tailwind CSS · shadcn/ui · Recharts · React Query |
| **Backend** | Node.js · Express 5 · TypeScript · Zod · Socket.IO · PDFKit · ExcelJS |
| **Auth** | Google OAuth 2.0 (teacher + students) · student passwords (bcrypt) · httpOnly JWT cookie |
| **Storage** | The teacher's Google Drive (production) · local JSON files (development/tests), behind one storage interface |
| **Tooling** | Vitest · Supertest · ESLint · GitHub Actions · Vercel (frontend) · Render (backend) |

## Features

- **Two roles.** Teacher (admin of the class) and Student. Access is checked on every API call.
- **Dashboards.** The teacher sees metrics, charts, upcoming classes, items that need attention and recent activity. Students see their progress, attendance, work due, fees and announcements.
- **Student management.** Register students (each gets an ID such as `STU-0001` and a temporary password), edit them, activate or deactivate them, upload profile pictures, and open a full profile with history.
- **Academic analytics.** Exams and marks, rankings with ties handled correctly, grade distribution, comparisons across exams and subjects, low-performer detection and each student's progression.
- **Attendance.** Sessions with Present, Late and Absent. Shows rates, students below the threshold, trends and a monthly calendar for students.
- **Resources.** PDFs, notes, slides, YouTube videos (played inside the app) and links. Each can go to the whole class or to selected students.
- **Assignments.** Attachments, deadlines, late-submission rules, student uploads and resubmission, marks and feedback. Statuses are Pending, Submitted, Late and Evaluated.
- **Scheduling.** Weekly and monthly calendars, repeating weekly classes, cancel and restore, and announcements.
- **Real-time messaging.** One-to-one chat with attachments, read receipts, a typing indicator, online presence and unread counts.
- **Payments.** Fee plans, monthly billing (safe to run twice for the same month), manually recorded payments, and statuses Paid, Partially paid, Pending and Overdue. There is no payment gateway.
- **Reports.** PDF (with charts), Excel and CSV. Covers academic, exam, class, attendance, monthly attendance, payment and outstanding-fee reports. Reports can be saved to Drive. Students can only generate reports about themselves.
- **Notifications.** In-app and live over Socket.IO. Automatic reminders go out for deadlines, upcoming classes and fees.
- **Backups.** A daily backup runs automatically and you can take one on demand. Restoring first takes a safety backup.
- **UI.** Light and dark mode. Layouts work on phone, tablet and desktop.

## Quick start (local, no Google account needed)

Requirements: **Node.js 20+** (22 recommended) and npm.

```bash
# 1. Backend
cd backend
cp .env.example .env          # defaults: local storage + dev login enabled
npm install
npm run seed                  # optional: demo students, marks, attendance, fees…
npm run dev                   # http://localhost:4100

# 2. Frontend (new terminal)
cd frontend
npm install
npm run dev                   # http://localhost:5173
```

Open http://localhost:5173 and click **Demo teacher** or **Demo student**. After seeding, any demo student can also sign in with their email (for example `amaya@example.com`) and the password `password123`.

To use Google sign-in and Google Drive storage, follow [docs/setup-guide.md](docs/setup-guide.md).

## Repository layout

```text
tuition-management-system/
├── backend/                 Express API (modular monolith)
│   ├── src/
│   │   ├── config/          validated environment config
│   │   ├── common/          errors, responses, event bus, utilities
│   │   ├── middleware/      authentication, authorisation, uploads, error handler
│   │   ├── storage/         storage interfaces + local driver + backups
│   │   ├── integrations/google-drive/   Drive driver + OAuth client + token store
│   │   ├── realtime/        Socket.IO gateway
│   │   ├── jobs/            reminder + backup scheduler
│   │   ├── modules/         one folder per business module (auth, students, academics, …)
│   │   ├── container.ts     composition root (wires modules together)
│   │   ├── app.ts           Express app
│   │   └── server.ts        process entry point
│   ├── scripts/seed.ts      demo data
│   └── tests/               Vitest + Supertest suites
├── frontend/                React SPA
│   └── src/
│       ├── components/      shadcn/ui primitives + shared components
│       ├── contexts/        auth, theme, socket
│       ├── features/        one folder per feature (pages, dialogs, hooks)
│       ├── layouts/         app shell (sidebar, top bar)
│       ├── routes/          router, guards, navigation
│       ├── services/        API client, query keys, socket
│       ├── hooks/ utils/ types/
├── docs/                    architecture, API, setup, deployment
├── .github/workflows/       CI and deployment
└── render.yaml              Render blueprint for the API
```

## Scripts

| Location | Command | Purpose |
|---|---|---|
| backend | `npm run dev` | API with auto-reload |
| backend | `npm test` | full test suite (unit, API, storage, real-time) |
| backend | `npm run lint` / `npm run typecheck` | static checks |
| backend | `npm run build` / `npm start` | production build and run |
| backend | `npm run seed` | demo data (`-- --force` to add to existing data) |
| backend | `npm run import-backup -- <file>` | import a backup bundle into the configured storage (for example local → Drive) |
| backend | `npm run drive:token` | print the stored Drive refresh token (for hosts without a persistent disk) |
| frontend | `npm run dev` | Vite dev server (proxies `/api` and `/socket.io` to the backend) |
| frontend | `npm test` / `npm run lint` | unit tests and lint |
| frontend | `npm run build` | type-check and production bundle |

## Documentation

- [Architecture](docs/architecture.md): module boundaries, the storage design, the security model, and how to add or extend modules.
- [API documentation](docs/api-documentation.md): every endpoint with its role requirements.
- [Setup guide](docs/setup-guide.md): local setup, environment variables, Google OAuth and Drive, troubleshooting.
- [Deployment guide](docs/deployment-guide.md): Render and Vercel, GitHub Actions, production checklist.

## Security notes

- OAuth credentials, tokens and `.env` files are never committed (see `.gitignore`).
- The teacher's Drive refresh token stays on the server, encrypted with AES-256-GCM. Browsers never receive Drive tokens or links. Students download files through the API, which checks their access first.
- The Drive scope is `drive.file`, so the app can only see files it created, never the rest of the teacher's Drive.
