# Project agent instructions

## Stack

- Next.js (App Router) + React + Tailwind CSS v4, TypeScript.
- Same stack as the design reference, https://www.madisonho.com/ (Next.js on Vercel, Tailwind v4, CSS-only motion and the View Transitions API, no GSAP/Lenis/Framer Motion).

## Redesign progress (branch `redesign`)

- The old static site (HTML/CSS/JS) was removed from this branch; it still lives on `main`.
- The page is currently empty: only the background is in place, in `app/globals.css`.
- Background: Anthropic Ivory `#FAF9F5`; text ink `#141413`.
- Guide lines: vertical only, 1px, `#A6B168`, every 96px, aligned to a centered 576px (24 × 24px) sheet like the reference grid. Tuned via `--line-color` and `--grid-major`.
- Tried and dropped: horizontal lines, thin 24px lines, and hand-drawn "quipu" cords with knots.

## Design and motion

- Prefer CSS animations and the View Transitions API over heavy animation libraries.
- Preserve and verify `prefers-reduced-motion` behavior for every animation change.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
