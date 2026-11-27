# Setup guide

## 1. Prerequisites

- **Node.js 20 or newer** (22 LTS recommended; `.nvmrc` pins 22) and npm
- Git
- For Google sign-in and Drive storage: a Google account for the teacher and access to [Google Cloud Console](https://console.cloud.google.com)

## 2. Local development (no Google needed)

```bash
git clone <your-repo-url> tuition-management-system
cd tuition-management-system

# Backend
cd backend
cp .env.example .env
npm install
npm run seed        # optional demo data
npm run dev         # → http://localhost:4100  (check: curl localhost:4100/api/health)

# Frontend (second terminal)
cd frontend
cp .env.example .env   # optional
npm install
npm run dev         # → http://localhost:5173
```

With the defaults (`STORAGE_DRIVER=local`, `ENABLE_DEV_LOGIN=true`), the login page shows **Demo teacher** and **Demo student** buttons. Data is stored under `backend/data/`, which is git-ignored. Delete that folder to start over.

The Vite dev server proxies `/api` and `/socket.io` to the backend. The browser only ever talks to `localhost:5173`, so cookies and WebSockets work without any CORS setup.

## 3. Environment variables

### Backend (`backend/.env`)

| Variable | Required | Default | Description |
|---|---|---|---|
| `NODE_ENV` | | `development` | `development`, `test` or `production` |
| `PORT` | | `4100` | API port |
| `FRONTEND_URL` | ✓ prod | `http://localhost:5173` | Public URL of the frontend. Used for CORS and for redirects after Google sign-in |
| `CORS_ORIGINS` | | | Extra allowed origins, comma-separated (for example Vercel preview URLs) |
| `JWT_SECRET` | ✓ | | 32+ random characters used to sign sessions. Generate one with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `JWT_EXPIRES_IN` | | `7d` | Session lifetime (`12h`, `7d`, …) |
| `COOKIE_SAMESITE` | | `lax` | Keep `lax` when the frontend proxies `/api`. Use `none` only for direct cross-site calls (this also forces `Secure`) |
| `COOKIE_SECURE` | | `true` in prod | Send the cookie over HTTPS only |
| `TEACHER_EMAIL` | ✓ | | The only Google account that gets the teacher role |
| `TEACHER_NAME` | | `Teacher` | Display name used before the first Google sign-in |
| `GOOGLE_CLIENT_ID` | ✓ for Google | | OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | ✓ for Google | | OAuth client secret |
| `GOOGLE_REDIRECT_URI` | ✓ for Google | | Must exactly match an authorised redirect URI, for example `http://localhost:5173/api/auth/google/callback` |
| `STORAGE_DRIVER` | | `local` | `local` or `google-drive` |
| `DATA_DIR` | | `./data` | Local data folder. In Drive mode it holds only the encrypted Drive token |
| `DRIVE_ROOT_FOLDER_NAME` | | `TuitionManagement` | Root folder created in the teacher's Drive |
| `GOOGLE_DRIVE_REFRESH_TOKEN` | | | Optional. Supply the teacher's refresh token directly (useful on hosts without a persistent disk) |
| `TOKEN_ENCRYPTION_KEY` | | `JWT_SECRET` | 32+ characters, used to encrypt the stored refresh token |
| `ENABLE_DEV_LOGIN` | | `false` | Password-less demo sign-in. **Refused when `NODE_ENV=production`** |
| `MAX_UPLOAD_MB` | | `15` | Maximum upload size |
| `JOBS_ENABLED` | | `true` | Background reminders and backups |
| `JOB_INTERVAL_MINUTES` | | `15` | How often reminders run |
| `BACKUP_INTERVAL_HOURS` | | `24` | Automatic backup interval (`0` disables it) |
| `BACKUP_RETENTION` | | `14` | Number of backup bundles to keep |

Empty values (`KEY=`) count as unset. Invalid configuration stops the server at start-up with a list of what's wrong.

### Frontend (`frontend/.env`)

| Variable | Description |
|---|---|
| `VITE_DEV_API_TARGET` | Backend URL for the dev proxy (default `http://localhost:4100`) |
| `VITE_SOCKET_URL` | Production only: backend origin for Socket.IO, because Vercel rewrites can't proxy WebSockets. Example: `https://tuition-api.onrender.com` |

## 4. Google OAuth and Google Drive setup

### 4.1 Create a Google Cloud project

1. Open https://console.cloud.google.com, click the project picker, then **New project** (for example "Smart Tuition").
2. Go to **APIs & Services → Library**, search for **Google Drive API**, and click **Enable**.

### 4.2 Configure the OAuth consent screen

1. **APIs & Services → OAuth consent screen** (on newer consoles: **Google Auth Platform → Branding / Audience / Data access**).
2. User type: **External**. Fill in the app name, support email and developer email.
3. **Scopes / Data access:** add `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile` and `.../auth/drive.file`.
   - `drive.file` is a *non-sensitive* scope. It only lets the app see files it created itself.
4. **Audience / Test users:** while the app is in *Testing*, add the teacher's Google account and any students who will use Google sign-in. Before real use, click **Publish app**. Otherwise Google expires refresh tokens after 7 days and only test users can sign in.

### 4.3 Create OAuth credentials

1. **APIs & Services → Credentials → Create credentials → OAuth client ID**, type **Web application**.
2. **Authorised JavaScript origins:** `http://localhost:5173` (and later your production frontend URL).
3. **Authorised redirect URIs:**
   - Local: `http://localhost:5173/api/auth/google/callback`
   - Production: `https://<your-frontend-domain>/api/auth/google/callback`
4. Copy the **Client ID** and **Client secret** into `backend/.env`:

```env
GOOGLE_CLIENT_ID=1234567890-abc.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-…
GOOGLE_REDIRECT_URI=http://localhost:5173/api/auth/google/callback
TEACHER_EMAIL=the.teacher@gmail.com
STORAGE_DRIVER=google-drive
```

> The redirect URI points at the **frontend** origin, and the frontend proxies `/api` to the backend. This keeps the OAuth state cookie and the session cookie on one site.

### 4.4 Connect Drive

1. Restart the backend. It logs `Google Drive not connected yet – waiting for the teacher to sign in`.
2. Open the app and click **"Teacher? Sign in with Google to connect Drive storage"**.
3. Approve the consent screen, including Drive access.
4. The backend stores the refresh token (encrypted), creates `My Drive/TuitionManagement/…`, and signs you in as the teacher.
5. Check it under **Settings → Data storage**, which should read *Google Drive · Connected*.

To reconnect (for example after revoking access in your Google account), use **Settings → Reconnect Google Drive**.

### 4.5 Moving local data to Drive

1. While still on `local`, open **Settings → Backups** and click **Back up now**. This writes a bundle to `backend/data/backups/`.
2. Switch `STORAGE_DRIVER` to `google-drive` and connect Drive (section 4.4).
3. Import the bundle into Drive (a safety backup of Drive is taken first):

   ```bash
   cd backend
   npm run import-backup -- ./data/backups/<bundle-file>.json
   ```

Records are imported, but uploaded files (PDFs, submissions, avatars) are not copied. Re-upload any files you still need.

## 5. Running tests and checks

```bash
cd backend && npm test && npm run lint && npm run typecheck
cd frontend && npm test && npm run lint && npm run build
```

Backend tests create an isolated app with a temporary data directory for each test file. They need no network access: Drive behaviour is tested against an in-memory fake of the Drive API (`backend/tests/fake-drive.ts`).

## 6. Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `Invalid environment configuration: JWT_SECRET …` at start-up | Set a 32+ character `JWT_SECRET` in `backend/.env` |
| `EADDRINUSE :4100` | Something else is using the port. Change `PORT` in `backend/.env` and `VITE_DEV_API_TARGET` in `frontend/.env` |
| Frontend shows "Cannot reach the server" | The backend isn't running, or the proxy target is wrong. Check `curl localhost:4100/api/health` |
| Google: `redirect_uri_mismatch` | `GOOGLE_REDIRECT_URI` must match an authorised redirect URI **exactly** (scheme, host, port, path, no trailing slash) |
| Google: "Access blocked: app has not completed verification" | Add the account as a test user, or publish the app (section 4.2) |
| Login page shows "This Google account is not registered" | The student's Google email must match the email the teacher registered |
| Teacher sign-in loops back to the consent screen | Google didn't return a refresh token. Remove the app at https://myaccount.google.com/permissions and sign in again |
| API returns 503 "Google Drive is not connected yet" | The teacher hasn't connected Drive, or the stored token can't be decrypted (did `TOKEN_ENCRYPTION_KEY` change?). Sign in again as the teacher |
| Drive connection lost after each deploy | The host's disk is ephemeral. Attach a persistent disk at `DATA_DIR`, or set `GOOGLE_DRIVE_REFRESH_TOKEN` (see the deployment guide) |
| Refresh token stops working after 7 days | The OAuth app is still in *Testing*. Publish it |
| `409 VERSION_CONFLICT` errors | Two backend instances are writing to the same Drive. Run a single instance |
| "Live" indicator shows *Offline* in production | Set `VITE_SOCKET_URL` to the backend origin and make sure the frontend URL is in `FRONTEND_URL`/`CORS_ORIGINS` |
| Signed out right after logging in (production) | Cookies are blocked cross-site. Use the Vercel `/api` rewrite (recommended), or set `COOKIE_SAMESITE=none` with HTTPS |
| Upload rejected: "File type not allowed" | Only document and image types are accepted (see `backend/src/middleware/upload.ts`) |
| Reminders didn't arrive on a free host | Sleeping services don't run jobs. They catch up on the next wake-up, or use a paid instance |
