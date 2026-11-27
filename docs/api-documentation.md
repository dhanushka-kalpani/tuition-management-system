# API documentation

Base URL: `/api` (in development the Vite server proxies it to `http://localhost:4100`).

## Conventions

- **Authentication:** an httpOnly `tms_session` cookie is set at sign-in. API clients may send `Authorization: Bearer <session token>` instead.
- **Roles:** **T** = teacher only, **S** = student only, **T/S** = both. "Own" means a student can only access their own records; asking for another student's records returns `403`.
- **Envelope**
  - Success: `{ "success": true, "data": …, "meta"?: { page, pageSize, total, totalPages } }`
  - Error: `{ "success": false, "error": { "code", "message", "details"? } }`
- **Error codes:** `VALIDATION_ERROR` (400, `details[]` has the path and message for each field), `BAD_REQUEST` (400), `UPLOAD_ERROR` (400), `UNAUTHORIZED` (401), `FORBIDDEN` (403), `NOT_FOUND` (404), `CONFLICT` / `VERSION_CONFLICT` (409), `TOO_MANY_REQUESTS` (429), `SERVICE_UNAVAILABLE` (503, Drive not connected), `INTERNAL_ERROR` (500).
- **Dates:** `YYYY-MM-DD` for calendar dates and ISO-8601 for date-times. Money uses 2-decimal numbers in the class currency.
- **Uploads:** `multipart/form-data`. List fields (for example `studentIds`) may be a JSON array string, comma-separated values, or repeated fields. Allowed types: PDF, DOC(X), PPT(X), XLS(X), ODT/ODP, RTF, TXT, CSV, ZIP, PNG, JPG. Avatars: PNG, JPG, WEBP up to 5 MB. Default limit: `MAX_UPLOAD_MB=15`.

## Health

| Method | Path | Role | Description |
|---|---|---|---|
| GET | `/health` | public | `{ status, time, storage: { driver, connected } }` |

## Auth: `/auth`

| Method | Path | Role | Description |
|---|---|---|---|
| GET | `/auth/options` | public | `{ googleEnabled, passwordEnabled, devLoginEnabled, storageDriver }` |
| GET | `/auth/google?as=teacher\|student[&consent=1]` | public | Redirects to Google. `as=teacher` also requests Drive access |
| GET | `/auth/google/callback` | public | OAuth callback. Sets the session cookie and redirects to `/{role}`, or to `/login?error=<code>` (`not_registered`, `account_inactive`, `email_unverified`, `google_cancelled`, `invalid_state`, `google_failed`) |
| POST | `/auth/login` | public | Body `{ identifier, password }`, where `identifier` is an email or student code. Student sign-in. Rate limited |
| POST | `/auth/dev-login` | public | Body `{ role, studentId? }`. Only when `ENABLE_DEV_LOGIN=true` (never in production) |
| POST | `/auth/logout` | any | Clears the cookie (204) |
| GET | `/auth/me` | T/S | `{ userId, role, email, name, picture?, hasPassword, lastLoginAt? }` |
| GET | `/auth/socket-token` | T/S | `{ token }`, valid for 5 minutes, for the Socket.IO handshake |
| POST | `/auth/change-password` | S | Body `{ currentPassword?, newPassword }`. `currentPassword` is required if a password is already set |

## Settings: `/settings`

| Method | Path | Role | Description |
|---|---|---|---|
| GET | `/settings` | T/S | `{ className, currency, lowAttendanceThreshold, passMark, paymentReminderDays }` |
| PUT | `/settings` | T | Partial update with any of the fields above |

## Students: `/students`

| Method | Path | Role | Description |
|---|---|---|---|
| GET | `/students?search&status&grade&page&pageSize` | T | Paginated list |
| GET | `/students/options` | T | All students as `{ id, studentCode, fullName, email, status, hasAvatar }` |
| POST | `/students` | T | Register. Body `{ fullName, email, phone?, grade?, school?, guardianName?, guardianPhone?, address?, notes?, enrollmentDate?, password? }`. Returns `{ student, temporaryPassword? }` |
| GET | `/students/me` | S | Own profile |
| GET | `/students/:id` | T/S own | Profile |
| PATCH | `/students/:id` | T | Update profile fields (email changes also update the login) |
| PATCH | `/students/:id/status` | T | Body `{ status: 'active' \| 'inactive' }`. Deactivation takes effect immediately |
| POST | `/students/:id/reset-password` | T | Body `{ password? }`. Returns `{ temporaryPassword? }` |
| POST | `/students/:id/avatar` | T/S own | Multipart `file` (image) |
| GET | `/students/:id/avatar` | T/S own | Image stream |

## Academics: `/academics`

| Method | Path | Role | Description |
|---|---|---|---|
| GET | `/academics/exams?subject&from&to` | T/S | Teacher: exams with `statistics`. Student: only exams they have a mark for, with `score`, `percentage`, `grade` |
| GET | `/academics/subjects` | T/S | Distinct subjects |
| POST | `/academics/exams` | T | Body `{ title, subject, type: exam\|quiz\|test\|assessment, examDate, maxMarks, description? }` |
| GET | `/academics/exams/:id` | T/S | Teacher: `{ exam, statistics, results[] }` (every active student, with rank). Student: `{ exam, statistics, result, rankedStudents }`, which contains no other students' data |
| PATCH | `/academics/exams/:id` | T | Partial update. `maxMarks` can't go below an existing score |
| DELETE | `/academics/exams/:id` | T | Deletes the exam and its marks |
| PUT | `/academics/exams/:id/marks` | T | Body `{ entries: [{ studentId, score \| null, remarks? }] }`. `null` means absent. Upserts and notifies students whose result changed |
| GET | `/academics/overview?subject&from&to` | T | Class analytics: `examComparison`, `subjects`, `distribution`, `rankings`, `topPerformers`, `needsAttention` |
| GET | `/academics/students/:studentId/performance` | T/S own | `progression[]` (score, %, class average, rank per exam), `subjects`, `latest`, `previous`, `improvement`, `best`, `overallRank` |

Grades: A ≥ 75%, B ≥ 65%, C ≥ 55%, S ≥ 40%, F below 40%. Ranks use competition ranking (1, 2, 2, 4), and absent students are not ranked.

## Attendance: `/attendance`

| Method | Path | Role | Description |
|---|---|---|---|
| GET | `/attendance/sessions?from&to` | T | Sessions with present, late and absent counts and the rate |
| POST | `/attendance/sessions` | T | Body `{ date, title, scheduleId?, notes?, records?: [{ studentId, status: present\|late\|absent, note? }] }` |
| GET | `/attendance/sessions/:id` | T | Session with named records and a summary |
| PATCH | `/attendance/sessions/:id` | T | Update `date`, `title`, `notes` |
| PUT | `/attendance/sessions/:id/records` | T | Body `{ records: [...] }`. Upserts per student |
| DELETE | `/attendance/sessions/:id/records/:studentId` | T | Remove one student from a session |
| DELETE | `/attendance/sessions/:id` | T | Delete a session |
| GET | `/attendance/summary?from&to` | T | Overall tally, per-student rates, `lowAttendance`, `trend`, `monthly` |
| GET | `/attendance/students/:studentId?from&to` | T/S own | Records, summary (with `belowThreshold`), monthly breakdown |

Attendance rate = (present + late) ÷ sessions where the student was marked.

## Resources: `/resources`

| Method | Path | Role | Description |
|---|---|---|---|
| GET | `/resources?search&type&topic` | T/S | Students only see resources shared with them, and the audience list is hidden |
| GET | `/resources/topics` | T/S | Distinct topics |
| GET | `/resources/:id` | T/S | Single resource (404 if not visible) |
| GET | `/resources/:id/download[?inline=1]` | T/S | File stream |
| POST | `/resources` | T | Multipart: `title, type (pdf\|youtube\|link\|note\|presentation), description?, topic?, lesson?, url?, audience (all\|selected), studentIds?` plus `file`. YouTube URLs are checked and `youtubeVideoId` is extracted |
| PATCH | `/resources/:id` | T | Same fields, all optional, plus an optional replacement `file` |
| DELETE | `/resources/:id` | T | Deletes the resource and its file |

## Assignments: `/assignments`

| Method | Path | Role | Description |
|---|---|---|---|
| GET | `/assignments` | T/S | Teacher: with `stats { assigned, submitted, evaluated, awaitingEvaluation }`. Student: visible assignments with `status` (`pending\|submitted\|late\|evaluated`) and `submission` |
| POST | `/assignments` | T | Multipart: `title, description, instructions?, dueDate, maxMarks, allowLateSubmissions, audience, studentIds?` plus `files` (up to 5) |
| GET | `/assignments/:id` | T/S | Assignment. Students also get their own `submission` and `status` |
| PATCH | `/assignments/:id` | T | Multipart. Any field, plus `removeAttachmentIds`, plus new `files` |
| DELETE | `/assignments/:id` | T | Deletes the assignment, its submissions and files |
| GET | `/assignments/:id/submissions` | T | `{ assignment, rows: [{ studentId, fullName, status, submission }] }` |
| POST | `/assignments/:id/submissions` | S | Multipart `files` plus `comment?`. Resubmitting replaces earlier files until the work is evaluated. Late submissions are flagged, or rejected when not allowed |
| PUT | `/assignments/:id/submissions/:submissionId/evaluation` | T | Body `{ marks, feedback? }`, where `marks ≤ maxMarks` |
| GET | `/assignments/:id/attachments/:fileId` | T/S | Download a brief (only if the assignment is visible) |
| GET | `/assignments/:id/submissions/:submissionId/files/:fileId` | T/S own | Download a submission file |
| GET | `/assignments/students/:studentId/history` | T/S own | Assignment history for one student |

## Scheduling: `/scheduling`

| Method | Path | Role | Description |
|---|---|---|---|
| GET | `/scheduling/classes?from&to&status` | T/S | Classes overlapping the range. `displayStatus` is `scheduled\|cancelled\|completed` |
| GET | `/scheduling/classes/upcoming` | T/S | Next 10 scheduled classes |
| GET | `/scheduling/classes/:id` | T/S | Single class |
| POST | `/scheduling/classes` | T | Body `{ title, topic?, description?, startsAt, endsAt, location?, meetingUrl?, repeatWeeks? (0–52) }`. Returns the created occurrences |
| PATCH | `/scheduling/classes/:id` | T | Partial update. Changing the time notifies students |
| POST | `/scheduling/classes/:id/cancel` | T | Body `{ reason? }`. Notifies students |
| POST | `/scheduling/classes/:id/restore` | T | Undo a cancellation |
| DELETE | `/scheduling/classes/:id` | T | Delete |
| GET | `/scheduling/announcements` | T/S | Pinned first, then newest |
| POST | `/scheduling/announcements` | T | Body `{ title, body, pinned? }`. Notifies students |
| PATCH / DELETE | `/scheduling/announcements/:id` | T | Update or delete |

## Payments: `/payments`

| Method | Path | Role | Description |
|---|---|---|---|
| GET | `/payments/students/:studentId/account` | T/S own | `{ student, totals { totalCharged, totalPaid, outstanding, overdue }, nextDue, charges[], payments[], feePlans[] }` |
| GET | `/payments/summary?from&to` | T | Collected (in range and this month), outstanding, overdue, `statusCounts`, `collectedByMonth`, `byMethod`, `studentsWithOutstanding` |
| GET / POST | `/payments/fee-plans` | T | Fee plans `{ name, amount, frequency: monthly\|term\|one-time, description?, active }` |
| PATCH / DELETE | `/payments/fee-plans/:id` | T | Delete returns 409 if charges use the plan. Deactivate it instead |
| GET | `/payments/charges?studentId&status&period&from&to` | T | Charges with `paid`, `balance`, `status` |
| POST | `/payments/charges` | T | Body `{ studentId, description, amount, dueDate, period?, feePlanId? }` |
| POST | `/payments/charges/generate` | T | Body `{ feePlanId, period?, dueDate, studentIds? }`. Bills active students and skips anyone already billed. Returns `{ created, skipped }` |
| PATCH / DELETE | `/payments/charges/:id` | T | The amount can't go below what has been paid. Delete returns 409 if payments exist |
| GET | `/payments/records?studentId&method&from&to` | T | Payments |
| POST | `/payments/records` | T | Body `{ studentId, chargeId, amount, paidOn, method: cash\|bank-transfer\|card\|online\|cheque\|other, reference?, notes? }`. Must not exceed the remaining balance |
| PATCH / DELETE | `/payments/records/:id` | T | Update or delete |

Charge status: **paid** (balance 0) · **overdue** (balance > 0 and past the due date) · **partially-paid** (something paid, not yet due) · **pending** (nothing paid, not yet due).

## Messaging: `/messages`

| Method | Path | Role | Description |
|---|---|---|---|
| GET | `/messages/conversations` | T/S | Teacher: one row per student. Student: their thread with the teacher. Each row has `lastMessage`, `unreadCount`, `online` |
| GET | `/messages/conversations/:studentId/messages?before` | T/S own | Newest 50 messages, oldest first, plus `hasMore`. Use `before=<ISO>` to page back |
| POST | `/messages/conversations/:studentId/messages` | T/S own | JSON `{ body }` or multipart `body` plus `file` |
| POST | `/messages/conversations/:studentId/read` | T/S own | Marks received messages as read and sends a `message:read` event |
| GET | `/messages/unread-count` | T/S | `{ count }` |
| GET | `/messages/attachments/:messageId` | T/S own | Attachment stream |

## Notifications: `/notifications`

| Method | Path | Role | Description |
|---|---|---|---|
| GET | `/notifications?unreadOnly&page&pageSize` | T/S | Your own notifications, newest first |
| GET | `/notifications/unread-count` | T/S | `{ count }` |
| POST | `/notifications/read-all` | T/S | `{ updated }` |
| POST | `/notifications/:id/read` | T/S | Mark one as read |
| DELETE | `/notifications/:id` | T/S | Delete |

## Reports: `/reports`

| Method | Path | Role | Description |
|---|---|---|---|
| GET | `/reports` | T/S | Report types available to the caller |
| GET | `/reports/:type?format=pdf\|xlsx\|csv&from&to&studentId&examId&month&archive` | T/S | File download. `archive=true` (teacher only) also saves a copy to `Reports/<category>` and returns `X-Archived-File-Id` |

| Type | Filters | Student access |
|---|---|---|
| `student-academic` | `studentId` (required for the teacher) | own |
| `class-performance` | `from`, `to` | — |
| `exam-results` | `examId` (required) | — |
| `attendance` | `from`, `to`, `studentId?` (class-wide when omitted) | own |
| `attendance-monthly` | `month=YYYY-MM` | — |
| `payments` | `studentId?` (statement), or `from`/`to` (collections) | own statement |
| `outstanding-payments` | — | — |

## Dashboard: `/dashboard`

| Method | Path | Role | Description |
|---|---|---|---|
| GET | `/dashboard/teacher` | T | Stats, upcoming classes, submissions to evaluate, recent activity, low attendance, attendance trend, academic overview, monthly collections |
| GET | `/dashboard/student` | S | Performance summary, latest marks, attendance, pending assignments, upcoming classes, recent resources, payment status, announcements |

## System: `/system`

| Method | Path | Role | Description |
|---|---|---|---|
| GET | `/system/storage` | T | `{ driver, connected, location, message? }` |
| GET | `/system/backups` | T | Backup list |
| POST | `/system/backups` | T | Create a backup now |
| POST | `/system/backups/:id/restore` | T | Restore (takes a safety backup first). Returns `{ restoredCollections }` |

## Socket.IO events

Connect with `io(url, { path: '/socket.io', auth: { token } })`, where the token comes from `GET /auth/socket-token`.

| Direction | Event | Payload |
|---|---|---|
| server → client | `message:new` | `Message` (sent to both the recipient and the sender's other tabs) |
| server → client | `message:read` | `{ studentId, readerId, readAt }` |
| server → client | `notification:new` | `Notification` |
| server → client | `typing` | `{ studentId, userId, isTyping }` |
| server → client | `presence` | `{ userId, online }`. The teacher receives student presence. Students receive only the teacher's |
| client → server | `typing` | `{ studentId, isTyping }` |
