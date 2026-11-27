# Architecture

## Overview

```text
 Browser (React SPA)
   │  HTTPS: /api/*  (session in an httpOnly cookie)
   │  WebSocket: /socket.io (short-lived socket token)
   ▼
 Express API: one deployable "modular monolith"
   ├── middleware: helmet, CORS, auth (JWT), role guards, uploads, central error handler
   ├── modules/    auth · students · academics · attendance · resources · assignments
   │               scheduling · payments · messaging · reports · notifications
   │               dashboard · settings · system
   ├── EventBus    in-process domain events (e.g. "assignment.created")
   ├── Realtime    Socket.IO gateway (rooms per user)
   ├── Jobs        reminders + scheduled backups
   └── Storage     Repository / FileStore / BackupService interfaces
          ├── local driver         JSON files + uploads on disk (dev/tests)
          └── google-drive driver  teacher's Drive: TuitionManagement/…
```

The backend runs as **one process** with **strict module boundaries**, which keeps operations simple for a small class. Each module could later be pulled out into its own service, because:

- modules talk to each other only through **service interfaces** that are passed in at construction (see `container.ts`);
- side effects that cross modules (notifications) go through **domain events**, not direct calls;
- each module owns its **own collections**. No module reads another module's data files directly.

## Backend module anatomy

Every module in `backend/src/modules/<name>/` follows the same layout:

| File | Responsibility |
|---|---|
| `<name>.types.ts` | Entity and DTO types |
| `<name>.schemas.ts` | Zod request validation (body, query) |
| `<name>.service.ts` | **Business logic.** No Express types here, so it is easy to unit test |
| `<name>.calculations.ts` / `.rules.ts` | Pure functions (maths, status rules), unit tested in isolation |
| `<name>.routes.ts` | Thin HTTP layer: parse input → call service → `sendOk` |
| `index.ts` | Module factory: creates repositories and service, returns `{ service, router }` |

Request flow: `router` → `authenticate` (in `app.ts`) → role guard (`teacherOnly` / `resolveStudentScope`) → schema `parse` → service → repository → storage driver. Errors thrown anywhere (`AppError`, `ZodError`, `MulterError`) are turned into the standard response by `middleware/error-handler.ts`:

```json
{ "success": true,  "data": { }, "meta": { "page": 1, "pageSize": 20, "total": 42, "totalPages": 3 } }
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "…", "details": [{ "path": "email", "message": "Invalid email" }] } }
```

### Module dependency map

```text
settings ◄──────────────┬───────────────┬──────────────┐
auth (accounts) ◄── students ◄── academics, attendance, assignments, payments, messaging, notifications
                                  │            │             │         │
reports ──────────────────────────┴────────────┴─────────────┘ (read-only)
dashboard ── reads from all of the above (read-only, owns no data)
notifications ◄── EventBus ◄── every module that publishes events
```

`StudentDirectory` (`students.types.ts`) is the read-only port other modules use for student lookups, so they never depend on the full `StudentService`.

## Storage design

Business code depends only on the interfaces in `storage/storage.types.ts`:

```ts
interface Repository<T> { findAll, findMany, findOne, findById, count, insert, insertMany, update, updateMany, delete, deleteMany }
interface FileStore     { save, read, delete }
interface DocumentStore { read, write(name, data, expectedVersion), list }   // used by JSON repositories
```

`StorageProvider.collection<T>(name)` returns a `Repository<T>`. It is currently backed by `JsonCollectionRepository`, which keeps each collection in one JSON document.

### Making Google Drive safe to use as a datastore

Drive is file storage, not a database. The repository layer adds the guarantees the app needs:

1. **Per-collection mutex.** Every read-modify-write on a collection is serialised inside the process, so concurrent requests can't overwrite each other's changes.
2. **Optimistic concurrency.** Each write sends the version it was based on (Drive's file `version`; locally, a content hash). If the file changed underneath, for example by a manual edit or a second instance, the write is rejected with `VersionConflictError`, and the repository reloads and re-applies the change (up to 3 attempts).
3. **Read cache.** Collections are cached in memory after the first load, so reads don't touch the network. Writes always go straight through to storage.
4. **Bulk operations.** `updateMany` and `insertMany` write once per batch, which keeps the number of Drive API calls low.
5. **Atomic local writes.** The local driver writes to a temp file and renames it into place.
6. **Backups.** `BackupService` snapshots every collection into a single bundle in `Backups/`, and keeps the newest `BACKUP_RETENTION` bundles. A restore first takes a `pre-restore` safety backup and then invalidates all caches.

Drive folder layout (created automatically on first teacher sign-in):

```text
TuitionManagement/
  Database/          students.json, examinations.json, marks.json, attendance.json, assignments.json,
                     submissions.json, schedules.json, announcements.json, payments.json, charges.json,
                     fee-plans.json, messages.json, notifications.json, resources.json, accounts.json, settings.json
  Resources/PDFs, Videos, Notes
  Assignments/Attachments, Submissions
  Messages/Attachments
  Students/Avatars
  Reports/Academic, Attendance, Financial
  Backups/
```

**Known limits:** writes go through a single process, so run **one backend instance** while on Drive storage. That suits a single tuition class. For more scale, switch to a SQL driver (next section).

### Replacing Google Drive with PostgreSQL or MySQL

1. Implement `Repository<T>` for SQL, for example `backend/src/storage/sql/sql-repository.ts`. The predicate-based methods can start as "load and filter". Add indexed query methods later where profiling shows a need.
2. Optionally implement `FileStore` (S3, local disk, or keep Drive for files).
3. Add a `STORAGE_DRIVER=postgres` branch in `storage/storage-provider.ts`.
4. Copy the data across by reading each collection with the old provider and inserting it with the new one. Backup bundles are plain JSON, so they work well for this.

Services, routes, the frontend and tests do not change.

## Authentication and security model

| Concern | Implementation |
|---|---|
| Teacher identity | Exactly one Google account (`TEACHER_EMAIL`). Signing in also grants Drive access (`drive.file` scope, offline) |
| Student identity | Google sign-in is allowed only if the email was registered by the teacher. Otherwise, email or student code plus a bcrypt-hashed password |
| Session | HS256 JWT in an `httpOnly`, `Secure` (production), `SameSite=Lax` cookie. Also accepted as a Bearer token for API clients |
| CSRF | SameSite cookies plus JSON/multipart-only state changes. The OAuth `state` parameter is bound to a short-lived cookie |
| Deactivation | Checked on **every request**, so a deactivated student is locked out immediately |
| Authorisation | `teacherOnly` / `studentOnly` guards. `resolveStudentScope` forces students to their own id on every per-student endpoint |
| Data scoping | Students never receive other students' marks, names, audience lists or files. Downloads are checked against assignment and resource visibility |
| Uploads | Size limit plus an allow-list of both extension **and** MIME type. HTML, SVG and executables are blocked |
| Drive token | Stored server-side with AES-256-GCM (`TOKEN_ENCRYPTION_KEY`). Never sent to the browser |
| Real-time | Socket handshake needs a 5-minute token with `purpose: socket`. Students only learn the teacher's presence |
| Rate limiting | Login, dev-login and change-password endpoints |
| Headers | `helmet`, no `x-powered-by`. `/api/health` does not reveal storage paths |
| Reports | CSV cells are escaped against formula injection |

## Events and notifications

Modules publish events (`common/events.ts`). `notifications.subscriptions.ts` is the **only** place that decides who is notified about what. Handlers run fire-and-forget. If one fails, the error is logged but never undoes the business operation that triggered it. Chat bursts are grouped (`groupKey`) into a single unread notification per conversation, and opening the conversation clears it.

Background jobs (`jobs/scheduler.ts`, every `JOB_INTERVAL_MINUTES`) send deadline, upcoming-class and payment reminders. Each one records that it was sent, so repeated runs are harmless. The same scheduler also prunes old notifications and takes scheduled backups.

## Frontend architecture

- **Feature folders** (`src/features/<feature>/`) hold pages, dialogs and feature hooks. Pages are lazy-loaded per route.
- **Server state** lives in React Query. All keys are in `services/query-keys.ts`, so mutations can invalidate related data across features (for example, recording a payment refreshes the dashboard).
- **`useApiMutation`** handles toasts and invalidation the same way everywhere.
- **`api-client.ts`** unwraps the response envelope, throws `ApiError`, and broadcasts a session-expired event on 401.
- **`SocketProvider`** keeps one connection per user and turns `notification:new` and `message:new` events into cache invalidations and toasts.
- **Design system.** shadcn/ui primitives in `components/ui`, theme tokens in `index.css` (light and dark), and chart colours in `utils/chart-theme.ts`.

## Adding a new backend module

Example: a "homework diary" module.

1. Create `backend/src/modules/diary/` with `diary.types.ts`, `diary.schemas.ts`, `diary.service.ts`, `diary.routes.ts` and `index.ts`. Copy the shape of a small module such as `scheduling`.
2. In `index.ts`, export `createDiaryModule(context, ...deps)`. Get repositories via `context.storage.collection<DiaryEntry>('diary')`.
3. Wire it in `container.ts` and mount the router in `app.ts` (`protectedApi.use('/diary', modules.diary.router)`).
4. Guard routes with `teacherOnly`, and use `resolveStudentScope` for per-student reads.
5. To notify users, add an event to `DomainEvents` and a handler in `notifications.subscriptions.ts`.
6. Add tests in `backend/tests/` using `createTestContext()` (an isolated app with a temp data directory).
7. Document the endpoints in `docs/api-documentation.md`.

## Adding a frontend feature

1. Add types to `src/types/api.ts` and query keys to `src/services/query-keys.ts`.
2. Create `src/features/diary/diary-page.tsx` (default export), plus any dialogs or hooks next to it.
3. Register a lazy route in `src/routes/router.tsx` and a menu item in `src/routes/navigation.ts`.
4. Use the shared building blocks: `PageHeader`, `StatCard`, `ChartCard`, `EmptyState`/`ErrorState`, `StatusBadge`, `FormField`, `ConfirmDialog` and `FileDropzone`.

## Extending an existing module

- **New field.** Add it to the entity type, the Zod schema, and the frontend type and form. JSON storage needs no migration. Old records simply don't have the field, so treat it as optional or use `??` defaults.
- **New rule or calculation.** Put it in the module's `*.calculations.ts` or `*.rules.ts` as a pure function and unit test it in `tests/calculations.test.ts`.
- **New report.** Add a builder method in `reports/report-builders.ts` and an entry in `REPORT_TYPES`. The PDF, Excel and CSV renderers work unchanged.
