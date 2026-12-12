# Barber Academy

Closed-pilot site where a student learns a haircut from a barber's course, with an AI tutor that answers only from content the barber approved. Next.js (App Router), Supabase, Tailwind 4, next-intl. Hebrew (RTL) is the default language, English is under `/en`.

@AGENTS.md

## Read first

- `docs/SPEC.md`: the product spec (Hebrew). Section numbers in code comments refer to it.
- `docs/DECISIONS.md`: how contradictions in the spec were settled, what is missing, known limits. Update it when a decision changes.

## How we work

- Seven stages. Stage 1 (accounts, consent, roles, audit log) is done. Stop after each stage, show the result, and start the next only after approval.
- Answer in plain Hebrew.
- The GitHub repository is public. Never commit keys, `.env.local`, real names, emails or student files. Use `example.com` addresses.
- Sample data only until legal review is done.

## Commands

- `npm run dev`: site at http://localhost:3000. Without `.env.local` only the public pages work.
- `npm run check`: lint, types, tests and build. Must pass before a commit.
- `npx vitest run tests/core.test.ts`: database permission tests. They run the real migrations in memory, no Supabase needed.

## Rules that must hold

1. A student sees only their own data, a barber only their own students. Staff need a second factor. The database enforces this, not just the page.
2. A minor without valid parental consent is never active. An admin cannot bypass it.
3. Only items the barber approved reach the student AI. Every answer names its source; with no approved source, the question goes to the barber.
4. Only the barber grades practical work and approves moving on.
5. Admin access to personal details needs a reason, which is logged. The audit log cannot be edited.
6. Never send names, emails, or student images or videos to Claude.

## Code conventions

- **Database:** read through row-level security. Write only through `security definer` functions that check permission and call `_audit`. Functions are closed by default: grant each one explicitly and add it to the list at the end of `tests/core.test.ts`.
- **Migrations:** add a new file. Never edit one that has been run.
- **Errors:** database functions raise a short code (`_fail('invite_used')`). Add it to `src/lib/rules.ts` and to `errors` in both message files.
- **Pages:** signed-in pages use `AreaShell` and `requireRole`. Public ones use `PublicShell`.
- **Forms:** use `useForm` from `src/components/form.tsx`. Server actions are in `src/lib/actions/`.
- **`serverClient()`** bypasses permissions. Use it only for functions granted to the server alone.
- **Text:** every string is in `messages/he.json` and `messages/en.json`; a test checks that the keys match. Use logical CSS (`ps-`, `me-`, `text-start`), not left and right.
- **Design:** colors are the tokens in `src/app/globals.css`. Gold is for the main action, purple only for AI.
