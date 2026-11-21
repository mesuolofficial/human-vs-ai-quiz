# Human vs AI Quiz

Quiz platform for the Afghan Initiative Society event, University of Lahore.
Next.js (App Router) + Neon Postgres, hosted on Vercel.

## Status
- Phase 1 (done): database, admin login, teams, questions (including bulk import, 2 to 10 options, True/False), settings.
- Phase 2 (done): team login (one device at a time), per-team shuffled questions, server-side timer, answer saving, auto-submit, result review, admin live monitor, reset, detailed results and CSV export.
- Phase 3 (next): live public big-screen page with real-time updates (Pusher).
- Phase 4 (next): final polish and a rehearsal with 4 phones.

## Setup
1. Create a free Neon project. Open its SQL Editor and run `schema.sql`.
2. Copy `.env.example` to `.env.local` and fill in `DATABASE_URL`, `ADMIN_PASSWORD`, `AUTH_SECRET`.
3. `npm install` then `npm run dev`, and open http://localhost:3000
4. Admin panel: /admin. Add teams and questions, then switch the quiz to Open in Dashboard.
5. Deploy: push to GitHub, import in Vercel, add the same three environment variables. Choose a Vercel region close to Pakistan and a Neon region near it as well.

## Notes
- Team passwords are stored as plain text on purpose, so the admin can read them out and print them.
- The countdown runs on the server clock. Refreshing or reconnecting does not reset it.
- Correct answers are never sent to the team phones until the quiz is completed.
