# vbottom

Phase 6 of a desktop-first academic and productivity dashboard for VIT students.

## Stack

- Next.js App Router and TypeScript
- Tailwind CSS
- PostgreSQL with Prisma ORM
- Lucide icons and small reusable UI primitives
- Database-backed VBottom accounts and persistent opaque sessions
- Provider-neutral VTOP adapters for authentication and the Phase 2 academic foundation, with encrypted server-side sessions

Attendance, results, academic events, and course-linked faculty are normalized and persisted in PostgreSQL after explicit user syncs. Tasks, goals, personal events, meetings, and assignments are user-created and stored independently. Direct VTOP schedule sync remains unavailable because the reviewed weekly timetable has no concrete occurrence dates. The application does not automate CAPTCHA or bypass VTOP security controls.

## Run locally

1. Install Node.js 20.9 or newer and PostgreSQL.
2. Copy `.env.example` to `.env` and set `DATABASE_URL`, `AUTH_SECRET`, `SIGNUP_INVITE_CODE`, and `VTOP_SESSION_ENCRYPTION_KEY`. Keep the documented `VTOP_BASE_URL`; never place VTOP credentials in environment files. For Supabase migrations, session mode on port 5432 is preferred, though the checked-in pooled migration runner also supports transaction mode.
3. Install dependencies with `npm install`.
4. Generate the Prisma client with `npm run db:generate`.
5. Apply committed migrations with `npx prisma migrate deploy`. For a Supabase pooled connection whose native Prisma migration engine cannot negotiate TLS, use `npm run db:migrate:pooled`.
6. Optionally create or update a bootstrap account with `npm run db:seed`, then remove `ADMIN_PASSWORD` from `.env`. Otherwise, create an account from `/signup` with the server-only invitation code. Registration stops automatically at 10 accounts.
7. Start the development server with `npm run dev`.
8. Open `http://localhost:3000` and sign in, or use the **Create one** link to register with the invitation code.

For a production verification, run `npm run typecheck` followed by `npm run build` and `npm start`.

## Data architecture

Pages and UI components consume functions in `services/`. Attendance, Schedule, Grades, Assignments, Calendar, and Staff use database-backed, owner-scoped services. User-created data uses owner-scoped functions in `services/user-data-service.ts`; academic pages read only normalized stored data.

The Prisma `DataSource` enum explicitly distinguishes imported `VTOP` records from user-created `USER` records.

Passwords are bcrypt-hashed. Login sessions use random opaque tokens; only an HMAC hash of each token is persisted, while the raw token is stored in an `HttpOnly`, `SameSite=Lax`, production-secure cookie. VBottom account passwords are completely separate from VTOP credentials.

## VTOP authentication adapter (superseded by Phase 2G)

The earlier generic JSON-adapter notes below are retained as phase history. Phase 2G replaces that adapter with the direct provider documented at the end of this file.

No provider URL is enabled by default. Review the provider and its CAPTCHA/security-control requirements before configuring it. Run `npm test` to execute the mocked VTOP authentication/session tests; automated tests never perform a live VTOP login.

### Phase 2F connection validation

Connect VTOP performs one bounded authentication flow and may run the initial attendance sync. Schedule, grades, calendar, and staff are not automatically synchronized. Assignments are not a VTOP dataset in VBottom.

The Settings page also provides an explicit **Verify connection** action. It checks local expiry and makes one lightweight authenticated profile request. The safe result is `CONNECTED`, `SESSION_EXPIRED`, `DISCONNECTED`, `VTOP_UNAVAILABLE`, or `INVALID_RESPONSE`; credentials, cookies, CSRF values, and raw provider responses are never returned to the browser.

This repository does not configure or endorse a live provider. In particular, it does not automatically use the undocumented Uni CC service. Leave `VTOP_AUTH_BASE_URL` empty until a provider has been reviewed and authorized and its response contract is known. If the provider requires bypassing CAPTCHA, anti-bot, or authentication controls, do not configure it.

For a manual test after an authorized provider has been configured:

1. Set the server-side VTOP URL/path configuration and a 32-byte base64 `VTOP_SESSION_ENCRYPTION_KEY`; never place VTOP user credentials in `.env`.
2. Start VBottom, sign in to the VBottom account, and open Settings.
3. Enter the VTOP ID and password in the Settings form and select **Connect VTOP**.
4. Confirm that Settings shows the student ID and an active session, then open Attendance and inspect the synchronized records.
5. Refresh Settings to confirm the encrypted server-side session persists, then select **Verify connection**.
6. Select **Disconnect VTOP** and confirm the connection disappears. Previously synchronized academic records and user-created data remain intact.

Automated tests use only mocked HTTP providers and the sanitized fixture in `test/fixtures/`; they never authenticate against VTOP or any third-party service.

## Unified calendar

The Calendar page is a read/aggregation view over `ScheduledClass`, `AcademicEvent`, `Assignment`, `Task`, `Goal`, `Meeting`, and `PersonalEvent`; it does not copy those records into a separate calendar table. The owner-scoped service loads all seven sources in parallel for the requested month, week, or day range and returns one normalized representation. Reusable `getUpcomingCalendarItems(userId, from, limit)` and `getTodayCalendarItems(userId)` queries are available for later dashboard work.

Month, week, and day views provide previous/next navigation, a Today action, item details, and accessible icon/type labels. USER tasks, goals, meetings, personal events, and assignments can be created, edited, deleted, or completed from the calendar. Database mutations authenticate the VBottom user and include both `userId` and `source: USER` constraints. Any legitimately dated VTOP classes and all VTOP academic events are read-only.

Application date/time input is interpreted in `Asia/Kolkata`. Timed values are converted once to UTC before PostgreSQL persistence and formatted back in IST for display. Date-only goals, tasks, assignments, and academic events use a UTC-midnight date anchor plus an explicit all-day flag, preventing date movement across timezone boundaries. Existing `ScheduledClass` rows are used directly; the calendar does not invent recurrence.

Academic-calendar refresh is manual. Previously synchronized VTOP records and USER records continue to work when VTOP is disconnected.

## Attendance planner

`/attendance/planner` combines stored per-Course attendance counts, calendar-aligned `ScheduledClass` rows, and stored CAT 1, CAT 2, and FAT `AcademicEvent` rows. Weekly timetable rows are placed only on dates marked instructional by the academic calendar, including explicit replacement day orders; theory/lab components remain independent because every calculation is keyed by the Course ID.

The default minimum is configured once through `DEFAULT_ATTENDANCE_PLANNER_CONFIG` and is currently 75%. Threshold decisions use the exact attended and total counts with a threshold scaled to hundredths of a percent. The comparison is performed as integer arithmetic (`attended × 10000 >= total × thresholdUnits`) rather than against a rounded display percentage. The conservative maximum skipped-class limit is `floor(attended × 10000 / thresholdUnits) - total`, clamped between zero and the number of dated classes available.

Milestone ranges include only scheduled classes with `startsAt >= now` and `startsAt < milestoneBoundary`. A timed milestone uses its exact timestamp. An all-day milestone boundary is 00:00 IST on its stored date. A class exactly at the boundary is excluded.

Current attendance is always displayed separately from projections. Attend-all, skip-all, selected-class, and custom-date scenarios run in the browser against immutable server-provided counts and dated classes; they never update Attendance, AttendanceRecord, or ScheduledClass. The planner remains usable from stored data while VTOP is disconnected and reports missing attendance, schedule, or milestone data without inventing values.

## Attendance synchronization

`lib/vtop/attendance/` defines the provider-neutral attendance contract, response normalizer, and testable sync orchestration. The server-side attendance service loads only the authenticated user's encrypted `VtopSession`, calls the configured adapter, validates and normalizes the result, and transactionally upserts VTOP semesters, courses, attendance summaries, and history records.

Set `VTOP_ATTENDANCE_PATH` to the reviewed provider's attendance endpoint path (it defaults to `/api/attendance`). It is resolved against `VTOP_AUTH_BASE_URL`; no third-party URL is enabled automatically. If the base URL is not configured, the Attendance page clearly disables live synchronization. Sync is manual and never polled.

Repeated synchronization is idempotent through per-user provider keys and per-attendance history keys. Cookies and CSRF values remain server-only and are never returned to the attendance page or browser. Automated attendance tests use mocked providers only.

## Schedule synchronization

`lib/vtop/schedule/` retains the provider-neutral dated-occurrence contract, strict normalizer, and testable sync orchestration for a future legitimate source.

The Schedule page reads owner-scoped class occurrences from PostgreSQL and provides day and week views. A sync transaction upserts each occurrence by provider ID when available, or by a deterministic internal natural key derived from the actual date/time/course fields when no provider ID exists. This internal key is not presented as a provider identifier.

Each occurrence stores its start and end timestamps and is indexed by owner, course, and start time. Schedule synchronization combines the weekly rows from `/vtop/processViewTimeTable` with instructional dates, holidays, last-instructional-day cutoffs, and explicit day-order overrides from `/vtop/processViewCalendar`.

## Grades and academic results

`lib/vtop/grades/` defines the interim strict `marksRes` contract, safe numeric normalization, and testable sync orchestration. Set `VTOP_GRADES_PATH` to a reviewed provider endpoint path (it defaults to `/api/grades`). The path is resolved against `VTOP_AUTH_BASE_URL`; no third-party URL is enabled automatically.

Current cumulative CGPA and degree-credit totals are stored separately in the owner-scoped `AcademicSummary`. Explicit semester SGPA, CGPA snapshots, and semester credit totals remain on their corresponding semester. Missing CGPA or SGPA stays unavailable and is never calculated from a different metric. Course grades are upserted by owner, semester, and a provider ID or deterministic internal natural key.

The Grades page shows cumulative progress, semester history, semester filtering, and course-level results. The dashboard uses synchronized cumulative values when available and otherwise retains its Phase 0 representative fallback. The interactive GPA/CGPA calculator is intentionally unchanged and is not implemented in Phase 2D. All automated grades tests use mocked provider responses.

## Assignments, academic events, and staff

`lib/vtop/foundation/` retains provider-neutral contracts for academic calendar events and course-linked staff data. The direct provider calls VTOP only.

Assignments are `DataSource.USER`, remain independently editable, and are never touched by VTOP synchronization. VBottom has no VTOP assignment sync action.

Academic events preserve exact start/end timestamps, multi-day ranges, provider categories, and normalized CAT 1, CAT 2, FAT, holiday, university-event, and academic-deadline kinds. `getAcademicMilestones(userId, semesterId)` provides future planner code with typed milestone records without parsing provider payloads. No planner calculation is implemented.

Staff stores only supplied directory fields. `StaffCourse` provides owner-scoped semester/course associations without requiring invented provider identifiers. The Staff page can filter these associations by semester. All Phase 2E automated tests use mocked responses; the real contracts and live provider remain disabled pending review.

## Phase 2G direct VTOP provider

Phase 2G supersedes the disabled generic JSON adapter. Set `VTOP_PROVIDER=direct`, `VTOP_BASE_URL=https://vtopcc.vit.ac.in`, and a 32-byte base64 `VTOP_SESSION_ENCRYPTION_KEY`. VBottom talks directly to VTOP over the platform HTTPS client with certificate verification enabled; it never calls a Uni CC backend.

The reviewed login sequence is:

1. `GET /vtop/prelogin/setup` to obtain the setup CSRF and initial cookies.
2. `POST /vtop/prelogin/setup` with `_csrf` and `flag=VTOP`.
3. `GET /vtop/login`, followed by `GET /vtop/get/new/captcha` if the CAPTCHA image is not already embedded.
4. Present the image to the signed-in VBottom user. VBottom never OCRs or solves it.
5. `POST /vtop/login` with `_csrf`, `username`, `password`, and the user-entered `captchaStr`.
6. Follow only a same-origin success redirect, extract `authorizedID` and the post-login `_csrf` from the authenticated page, and preserve only `SERVERID`, `cookiesession1`, and `JSESSIONID`.

The password and pre-login state are AES-256-GCM encrypted with the VBottom user ID as authenticated associated data in `VtopAuthChallenge`. The random challenge token is stored only as a SHA-256 hash. A challenge expires after five minutes by default, belongs to one user, is consumed before the login submission, and is deleted on success, failure, expiry, disconnect, or replacement. CAPTCHA answers are never persisted. Authenticated cookies and CSRF remain encrypted in the existing `VtopSession` and never enter React props, browser storage, or public environment variables.

Reviewed direct operations are:

- Attendance summary: `POST /vtop/processViewStudentAttendance`
- Attendance history: `POST /vtop/processViewAttendanceDetail`
- Timetable course/slot source: `POST /vtop/processViewTimeTable`
- Per-semester grades: `POST /vtop/examinations/examGradeView/doStudentGradeView`
- Grade details observed but not currently persisted: `POST /vtop/examinations/examGradeView/getGradeViewDetails`
- Academic calendar: `POST /vtop/processViewCalendar`
- Session verification: `POST /vtop/studentsRecord/StudentProfileAllView`

Attendance, per-semester grades, and the academic calendar require a semester ID actually observed in the authenticated VTOP page/session. VBottom does not synthesize semester IDs. If VTOP does not expose one, the session remains connected and those operations report that the semester is unavailable.

The reviewed timetable response establishes course, slot, venue, and faculty rows but not a reliable mapping to concrete dated class occurrences. Direct Schedule sync therefore remains unavailable rather than inventing `ScheduledClass` data that would corrupt the calendar or attendance planner. No reviewed VTOP assignments or standalone staff-directory endpoint was found. Staff sync is limited to faculty named on the authenticated student's registered timetable rows and their exact course associations; it does not claim to be a university directory.

Authenticated provider requests detect login-page, redirect-to-login, HTTP 401/403, session-expired, and invalid-CSRF responses. The affected encrypted `VtopSession` is removed and the UI asks the user to reconnect; synchronized academic data remains available. All-day academic-calendar values use UTC-midnight date anchors with an explicit `allDay` flag so India-time rendering cannot move them to another date.

Automated tests use only sanitized HTML and mocked HTTP responses. A real VTOP login is intentionally never performed by the test suite. Manual live testing must be done by the user in Settings with their own credentials and CAPTCHA; credentials must never be pasted into source, `.env`, terminal commands, or chat.
