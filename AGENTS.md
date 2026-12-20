# AGENTS.md — TripReflow Engineering & GitHub Workflow Standard

This document is permanent operational policy for all AI coding agents and human contributors working on **TripReflow** (`https://github.com/VedantDevTech/TripReflow.git`). Follow every rule below in all future sessions and development phases.

---

## 1. Repository & Branch Policy

- **Official Remote Repository:** `https://github.com/VedantDevTech/TripReflow.git` (`origin`)
- **Default Branch:** `main`
- **No Force-Pushing:** Never run `git push --force`, `git push --force-with-lease`, `git reset --hard` on pushed commits, or overwrite teammate changes. Always `git fetch origin` / `git pull --rebase origin main` before pushing if upstream commits exist.
- **No Unrequested Infrastructure Deployment:** Do not provision or deploy paid AWS resources or external cloud infrastructure unless explicitly instructed by the user.

---

## 2. Continuous Commit & Push Cadence

1. **Incremental Delivery:** Commit and push continuously after every meaningful feature, component, bug fix, test suite addition, or milestone. Never wait until the end of an entire phase to push.
2. **Conventional Commits:** Use clear, descriptive Conventional Commit messages:
   - `feat(<scope>): ...` — new user-facing or domain capability
   - `fix(<scope>): ...` — bug, layout, validation, or calculation fix
   - `docs(<scope>): ...` — documentation & progress ledger updates
   - `test(<scope>): ...` — unit, integration, or e2e test coverage
   - `refactor(<scope>): ...` — structural cleanup preserving behavior
   - `chore(<scope>): ...` — tooling, config, or dependency maintenance
3. **Pre-Push Verification Gate:** Before pushing code changes, run:
   - `npm run typecheck` (`tsc --noEmit`)
   - `npm run lint` (`eslint src tests`)
   - `npm run test` (`vitest run`)
   - `npm run build` (`next build`) when routes, configs, or dependencies change
4. **Push Verification & Reporting:** After every push, verify remote sync (`git status -sb` / `git rev-parse HEAD`) and include both the **commit hash** and the **GitHub commit URL** (`https://github.com/VedantDevTech/TripReflow/commit/<commit-hash>`) in your user report.

---

## 3. Mandatory `docs/DEVELOPMENT_PROGRESS.md` Discipline

Update `docs/DEVELOPMENT_PROGRESS.md` with **every meaningful push**. Because **ChatGPT (Nexa)** and human reviewers independently audit the GitHub repository against product requirements and progress claims, `docs/DEVELOPMENT_PROGRESS.md` must remain strictly factual, current, and free of exaggeration.

Every update to `docs/DEVELOPMENT_PROGRESS.md` must include all 16 sections below plus the 27-module roadmap matrix:
1. Current development phase
2. Completed features
3. Features in progress
4. Modified files
5. Pending requirements
6. Working frontend routes
7. Backend implementation status
8. API integration status
9. Real versus simulated functionality
10. TypeScript verification
11. ESLint results
12. Unit test results
13. Production build results
14. Known bugs
15. Technical limitations
16. Next development steps

Module status classifications must explicitly distinguish:
`Completed` • `In progress` • `Planned` • `Simulated` • `Requires external API` • `Tested`

---

## 4. Security, Port & Architecture Invariants

- **Strict Secret Hygiene:** Never stage or commit `.env`, `.env.local`, `.env.*.local`, AWS credentials, OAuth client secrets, transit API keys, private user data, `node_modules/`, `.next/`, `coverage/`, or `*.tsbuildinfo`. Only `.env.example` with safe placeholders may be tracked.
- **Port Isolation (`:3001`):** Keep `dev` and `start` scripts bound to port `3001` (`-p 3001`). Never interfere with independent projects or processes running on port `3000`.
- **Server-Capable Next.js Build:** Maintain standard Next.js App Router server output suitable for AWS EC2 (`next start -p 3001`). Never set `output: 'export'`.
- **Honest Engineering Boundaries:** Never invent probability percentages, fake live transit routes for unverified cities, fake testimonials/statistics, or simulated password storage. Keep deterministic domain logic in `src/features/`, demonstration data isolated in `src/data/demo/`, and server secrets isolated from client components.
