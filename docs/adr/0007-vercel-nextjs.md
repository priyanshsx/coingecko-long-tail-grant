# 0007. Host everything on Vercel, with a Next.js and TypeScript web app

- Status: Accepted
- Date: 2026-12-09

## Context

The lookup and the Blink need code that runs on a server: one to keep API keys out of the browser, the other to answer `POST` requests with a transaction. GitHub Pages is static only. Blinks are tied to the domain they are served from.

## Decision

- One Vercel project on the **Hobby plan**, on the default `*.vercel.app` domain, under Sagar's account. No custom domain.
- **`web/`:** Next.js (App Router), TypeScript, Tailwind, managed with pnpm. Vercel's root directory is `web/`.
- **`launchlab/`:** the Python pipeline, which stays in the repo and never runs on Vercel.
- **No database.** The study is static JSON exported into `web/`. Lookups are computed per request and cached.
- **Branches:** feature branches with PRs into `main`. Priyansh reviews any change to definitions or methodology.

## Consequences

- One deploy and one domain for the site, the API and the Blink.
- Vercel Hobby limits apply: functions run for at most 300 s, and response bodies are capped at 4.5 MB.
