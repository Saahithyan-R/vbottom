# VBottom production deployment

VBottom is a single Next.js application backed by Supabase PostgreSQL. Deploy it as one Vercel project; no worker, Redis, or extra service is required.

## Required production environment variables

Configure these as server-only Vercel environment variables. Never prefix them with `NEXT_PUBLIC_`.

- `DATABASE_URL`: Supabase transaction-pooler connection on port 6543. Use TLS; the app also pins the bundled Supabase CA and enables certificate verification.
- `AUTH_SECRET`: at least 32 random characters, unique to this application.
- `SIGNUP_INVITE_CODE`: a private random value of at least 16 characters, shared only with approved users. Registration is capped at 10 accounts.
- `VTOP_SESSION_ENCRYPTION_KEY`: a base64-encoded, 32-byte AES key, distinct from `AUTH_SECRET`.
- `VTOP_BASE_URL`: the campus VTOP origin. This Chennai deployment uses `https://vtopcc.vit.ac.in`.

Optional server-only tuning values are `VTOP_PROVIDER`, `VTOP_AUTH_TIMEOUT_MS`, `VTOP_AUTH_CHALLENGE_TTL_SECONDS`, and `VTOP_SESSION_TTL_MINUTES`. `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `ADMIN_NAME` are needed only when explicitly running the seed command. The application does not use `VTOP_AUTH_BASE_URL` or configurable endpoint paths.

## Safe release sequence

1. Rotate any database password that has ever appeared outside a secret store, then update `DATABASE_URL` in Supabase/Vercel without committing it.
2. Enable and confirm Supabase backups in the Supabase dashboard.
3. Install with `npm install` and verify with `npm run db:generate`, `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build`.
4. Against the intended production database, run `npm run db:migrate:pooled` followed by `npm run db:status:pooled`. Never run `prisma migrate reset`.
5. Import the repository into Vercel, select the Next.js framework preset, use the default install command, and use `npm run build` as the build command. Node.js 22 is declared in `package.json`.
6. Add the required environment variables to the Production environment and deploy.
7. Run a manual smoke test: VBottom login, protected redirect, manual VTOP CAPTCHA connection, attendance/grades/calendar sync, productivity CRUD, logout, and responsive layouts.

The weekly VTOP timetable remains non-authoritative for dated class occurrences. Zero `ScheduledClass` dated records is valid. Assignments remain manually entered.
