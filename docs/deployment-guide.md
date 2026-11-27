# Deployment guide

The recommended setup is the **backend on Render** and the **frontend on Vercel**, with Vercel proxying `/api` to Render so the browser sees a single origin.

```text
 Browser ──HTTPS──► Vercel (static React app)
   │                  └─ rewrite /api/*  ──► Render (Express API) ──► Google Drive (teacher)
   └──WebSocket (VITE_SOCKET_URL) ─────────► Render (/socket.io)
```

Why proxy `/api`? Session and OAuth cookies then stay first-party (`SameSite=Lax`), which browsers never block. Vercel rewrites can't carry WebSockets, so Socket.IO connects to Render directly using a short-lived token, and no cookie is needed for that connection.

## 1. Backend on Render

### Option A: Blueprint (uses `render.yaml`)

1. Push the repository to GitHub.
2. In Render: **New → Blueprint**, select the repository, and confirm the `tuition-management-api` service.
3. Fill in the secret values when prompted:
   - `FRONTEND_URL`: for example `https://smart-tuition.vercel.app`
   - `TEACHER_EMAIL`, `TEACHER_NAME`
   - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
   - `GOOGLE_REDIRECT_URI`: `https://smart-tuition.vercel.app/api/auth/google/callback` (the **frontend** domain)
   - `GOOGLE_DRIVE_REFRESH_TOKEN`: leave empty if you use the persistent disk
4. `JWT_SECRET` and `TOKEN_ENCRYPTION_KEY` are generated automatically.

The blueprint attaches a 1 GB persistent disk at `/var/data` (`DATA_DIR`). The encrypted Drive token survives redeploys there. Persistent disks need a paid instance type.

### Option B: Manual web service

- Root directory `backend`, runtime Node 22
- Build `npm ci && npm run build`, start `npm start`
- Health check path `/api/health`
- Environment: as listed above, plus `NODE_ENV=production` and `STORAGE_DRIVER=google-drive`

### Free tier / no persistent disk

Without a disk the encrypted token file disappears on each deploy. Instead:

1. Deploy, then sign in as the teacher once (this connects Drive).
2. Get the refresh token. Run the backend locally with the same Google credentials and `STORAGE_DRIVER=google-drive`, sign in as the teacher, then run `npm run drive:token` in `backend/`.
3. Set it as `GOOGLE_DRIVE_REFRESH_TOKEN` on Render. Treat it like a password.

Note: free instances sleep when idle. The first request after a while is slow, and background reminders only run while the instance is awake.

## 2. Frontend on Vercel

1. **New Project**, import the repository, and set the **Root Directory** to `frontend`. The framework preset is Vite (build `npm run build`, output `dist`).
2. Edit `frontend/vercel.json` and replace `https://YOUR-BACKEND.onrender.com` with your Render URL. Commit the change.
3. Add the environment variable `VITE_SOCKET_URL=https://<your-render-service>.onrender.com`.
4. Deploy. `vercel.json` also adds SPA fallback routing and security headers.

Then, in Google Cloud Console → Credentials, add:

- Authorised JavaScript origin: `https://<your-vercel-domain>`
- Authorised redirect URI: `https://<your-vercel-domain>/api/auth/google/callback`

If you use preview deployments, add their URLs to `CORS_ORIGINS` on Render as well. Socket.IO's CORS check uses that list.

## 3. GitHub Actions

`.github/workflows/ci.yml` runs on every push and pull request. For each app it installs, lints, type-checks, tests and builds.

`.github/workflows/deploy.yml` runs after CI succeeds on `main` (or manually from the Actions tab). Each job is skipped unless its secrets exist:

| Secret | Where to find it |
|---|---|
| `RENDER_DEPLOY_HOOK_URL` | Render → service → Settings → Deploy Hook |
| `VERCEL_TOKEN` | https://vercel.com/account/tokens |
| `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` | Run `npx vercel link` inside `frontend/`, then read `.vercel/project.json` (don't commit that folder) |

With these set, merging to `main` gives you: CI passes, the Render deploy is triggered, and Vercel builds and deploys.

The blueprint sets `autoDeploy: false` so Render deploys only after CI has passed. If you prefer Vercel's and Render's own Git integrations, turn on auto-deploy there and remove `deploy.yml`.

## 4. Production checklist

- [ ] `NODE_ENV=production`, and `ENABLE_DEV_LOGIN` unset or false (the server refuses to start otherwise)
- [ ] Strong, unique `JWT_SECRET` and `TOKEN_ENCRYPTION_KEY`, stored only in the host's secret settings
- [ ] `TEACHER_EMAIL` is the correct Google account
- [ ] OAuth consent screen **published**, so refresh tokens don't expire after 7 days
- [ ] Redirect URI and JavaScript origin use the production frontend domain
- [ ] `vercel.json` rewrite points at the Render URL, and `VITE_SOCKET_URL` is set
- [ ] **One** backend instance (Drive JSON storage relies on a single writer)
- [ ] Persistent disk mounted at `DATA_DIR`, **or** `GOOGLE_DRIVE_REFRESH_TOKEN` set
- [ ] Teacher has signed in once and Settings shows *Google Drive · Connected*
- [ ] Take a manual backup and confirm it appears under `TuitionManagement/Backups`
- [ ] `GET https://<frontend>/api/health` returns `{"status":"ok", "storage":{"connected":true}}`

## 5. Operations

- **Backups:** a scheduled backup runs every `BACKUP_INTERVAL_HOURS`, and the newest `BACKUP_RETENTION` bundles are kept. To restore, use **Settings → Backups → Restore**. A safety backup is taken first.
- **Rotating secrets:** changing `JWT_SECRET` signs everyone out. Changing `TOKEN_ENCRYPTION_KEY` makes the stored Drive token unreadable, so the teacher has to sign in with Google again.
- **Revoking access:** the teacher can remove the app at https://myaccount.google.com/permissions. Drive calls then fail with 503 until the teacher reconnects.
- **Logs:** structured lines on stdout (`[info]`, `[warn]`, `[error]`), which you can read in the Render dashboard.
- **Scaling beyond one class:** move to a SQL storage driver (see [architecture.md](architecture.md#replacing-google-drive-with-postgresql-or-mysql)). After that, multiple instances become possible. Socket.IO would then need a Redis adapter.

## Alternative hosts

Any Node 20+ host works for the backend (Railway, Fly.io, a VPS with `npm run build && npm start` behind nginx or Caddy). Any static host works for the frontend, as long as it can rewrite `/api/*` to the backend. Without a rewrite, set `COOKIE_SAMESITE=none` and add the frontend origin to `CORS_ORIGINS`. Cross-site cookies are less reliable in Safari, so a same-origin setup is strongly preferred.
