# Trip Bill Splitter: project context and handoff

Read this first. It summarises the product, decisions, current state and the working history with the user, so a new session can continue without the old chat.

## What this is
A website for friends to split expenses after a trip or party. No payment integration. The admin (the user) creates a split and adds expenses. Friends open one public view-only link and see everything, live.

## Stack
- Next.js 16.4.6 (App Router, `src/` dir, TypeScript, Tailwind v4, Turbopack, **Cache Components enabled**) and React 19.
- Supabase (Postgres) accessed **server-side only over REST** with the service key. There is no Supabase JS client. Hosting target is Vercel.
- **AGENTS.md says this Next.js has breaking changes.** Read `node_modules/next/dist/docs/` before using Next APIs. Notable: `params` is a Promise, and pages awaiting `params` must sit inside `<Suspense>` (see `src/app/s/[id]/page.tsx`).
- Node 26, npm. On Windows PowerShell, `npm` may be blocked; use `npm.cmd` or Command Prompt.

## Run it
```
npm install
copy .env.sample .env      # then fill in the two Supabase values
npm run dev                # http://localhost:3000
```
Env vars (see `.env.sample`): `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` (a `sb_secret_...` key or the legacy `service_role` key; server-only, never `NEXT_PUBLIC_`).
If both are empty, the app falls back to local JSON files in `.data/` (git-ignored). This is dev only, since Vercel's disk is ephemeral.
Database: run `supabase.sql` in the Supabase SQL Editor. **It DROPS and recreates `admins`, `sessions` and `splits`, wiping all data.** The user has already run it once on their project.

**Do not run `next build` while `npm run dev` is running.** Both write to `.next` and corrupt each other. This caused fake hydration errors once. If you see them, stop dev, delete `.next` and restart.

## Product rules (agreed with the user)
- Home: create a split with a trip name, number of people and their names.
- Add expenses one by one: title, amount, currency (default INR, chosen per expense), one **or several payers** (with amounts), and who is in the split (select all / clear). "Proceed" gives an equal split in exact cents, e.g. 500/3 gives 166.67, 166.67, 166.66. Each share is then editable, for example 167/167/166, and the form warns and blocks saving if the shares don't sum to the total.
- Per-expense "who pays whom": whoever owes the most pays the person owed the most first, then the remainder goes to the next creditor. Ties are broken by people order. This minimises payments. Example (user-confirmed): A pays 400 and B pays 500 for 900 shared by A, C, D. C pays B 300, D pays B 200, D pays A 100. The older proportional approach was **rejected** by the user.
- Dashboard: one card per person (owes or gets back). Clicking a card or pill opens that person's **ledger table** (Expense, Paid, Share, Net, running Balance, with a totals row per currency). Below it is a **Summary** with one row per other person, net across all expenses (positive means they pay you, negative means you pay them, plus a net total).
- "Settlement" button (admin only) toggles `settlementShown` on the split, which **reveals the fewest-transfers settlement to everyone** with the link. It is global and netted across all expenses, so it can differ from the per-expense lines.
- Sharing: public view link `/s/<id>`, with the page polling every 8s. Edit link `/s/<id>?key=<editToken>` is secret. The browser stores the key in localStorage `edit:<id>`. Anyone with the view link can see all expense, spend and split details; this is intended.
- Admin accounts: email and password (scrypt hashes, 30-day httpOnly cookie session, hashed token in DB). `/login` handles sign in and register, and `/dashboard` lists the user's splits with open, copy link and delete. A split created while signed in is owned by that account, and the owner gets the edit key from the API automatically. "Save to my dashboard" claims a split from an edit link. No password reset or login rate limiting yet.
- Money maths is in integer cents (`calc.ts`).

## Code map
- `src/lib/types.ts`: Person, Expense, SplitData (`settlementShown?`), currencies, `uid`.
- `src/lib/calc.ts`: `balances`, `settle`, `splitEqually`, `validExpense`, `expenseOwes`, `ledgerFor`, `pairSummary`, `fmt`.
- `src/lib/store.ts`: Supabase REST or local-file storage for splits, admins and sessions. `src/lib/auth.ts`: password hashing, sessions, `currentAdmin`.
- API: `api/splits` (POST create), `api/splits/[id]` (GET returns `{data,isOwner,editToken?}`, PUT needs the `x-edit-token` header, DELETE is owner-only), `api/splits/[id]/claim`, `api/auth/{register,login,logout,me}`, `api/my/splits`.
- UI: `app/page.tsx` (home), `app/s/[id]/page.tsx` plus `components/SplitApp.tsx` (main split page), `components/ExpenseForm.tsx`, `app/login`, `app/dashboard`, `components/AuthNav.tsx` and `ThemeToggle.tsx` (sticky top bar), `app/globals.css` (CSS-variable theme: light and dark, glass cards, ledger table styles).
- Known gotcha: heredocs containing apostrophes in the Bash tool failed once. Use the file Write tool for TS/TSX files.

## Design
Bright and dark themes (follows the system, with a ◐ toggle saved in localStorage), glassmorphism cards on a soft gradient, indigo and violet accent, a professional look. The user complained earlier that the design looked "too old" and that the sign-in and dashboard layout was bad. These have been redone, but **they have never been visually checked by the assistant (no browser)**. Ask the user for feedback.

## Status
- Built and passing `tsc`, `eslint` and `next build`. API flows were tested in local-file mode only. Nothing has been tested in a browser by the assistant, and nothing has been tested against live Supabase by the assistant. The user ran it against their Supabase and reported UI feedback.
- **Git:** the repo has local commit `96abe75` on `main`, and everything after it is uncommitted. Local git identity is `Indra-Sai` / `indrasairagam@gmail.com`. The remote is `https://github.com/Indra-Sai/bill-splitter.git`, but the push failed with HTTP 403, a stale or limited cached credential. The user needs to fix the login (clear the `git:https://github.com` entry in Windows Credential Manager and sign in again as Indra-Sai) or run `gh auth login`. Then commit and push. Commit trailer: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- **Not deployed yet.** Plan: push to GitHub, import into Vercel, set the two env vars, share `/s/<id>`.

## Open ideas and TODO
- Restyle `ExpenseForm` to match the glass design (it only inherits the colours) and add a step layout.
- An "add me" shortcut when adding expenses (needs a notion of "who am I").
- Password reset and login rate limiting.
- Optional: a per-expense proportional payment mode, if the user asks.
- Commit, push and deploy.

## How the user likes to work
- Short, direct answers. They approve decisions in chat, so ask before changing agreed behaviour.
- They are on Windows 11 (VS Code, PowerShell, which may block npm scripts).
- Never print or commit `.env` contents.

## Moving to a new laptop
Copy the folder **without** `node_modules` and `.next`. Then:
1. Install Node 20+ and git.
2. `npm install`.
3. Recreate `.env` from `.env.sample`, since `.env` is git-ignored and holds secrets. Copy it over privately, not through chat or git.
4. `git config --local user.name "Indra-Sai"` and `git config --local user.email "indrasairagam@gmail.com"` (the repo's local config travels with `.git`, but check it).
5. `npm run dev`.
