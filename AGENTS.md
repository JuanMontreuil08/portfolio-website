# Project agent instructions

## Stack

- Next.js (App Router) + React + Tailwind CSS v4, TypeScript.
- Same stack as the design reference, https://www.madisonho.com/ (Next.js on Vercel, Tailwind v4, CSS-only motion and the View Transitions API, no GSAP/Lenis/Framer Motion).

## Redesign progress (branch `redesign`)

- The old static site (HTML/CSS/JS) was removed from this branch; it still lives on `main`.
- Colours (`app/globals.css`): flat background `#ADBA5E` (grass green, not an official Wimbledon colour; Wimbledon publishes no hex for its court); text and caret `#4E2C58` (dark purple, 5.46:1 contrast on the green). `#E7E5D7` (Wimbledon white) is kept as a token for later.
- Type: same as the reference, Architects Daughter (prose, 16px / 24px) and IBM Plex Mono (titles, labels), via `next/font/google`.
- Layout: centered 576px (24 × 24px) sheet; the intro starts at the reference's position, leaving room for a header row (avatar and name) above it.
- Header: portrait coin, same size and place as the reference (84px photo in a 96px span, top-left of the sheet). `public/images/coin-portrait.webp` is a 256px circular crop of the head from the Wimbledon-plate portrait, with some air around it. Both rings (hairline and dashed) are Wimbledon white via `--coin-ring-color`. Beside it, as in the reference: name in IBM Plex Mono 15px/600 and "Lima, Peru" in Architects Daughter 15px.
- Intro: justified paragraph with the reference's typewriter effect (`app/typewriter.tsx`): CSS Custom Highlight API hides the untyped text, a 1.4px caret moves over `--dur-type` (5s for the whole text), a key or click finishes it, reduced motion shows it at once.
- Communities (`app/communities.tsx`), right side of the header: label "Communities" in the location style, starting level with the portrait's top and right-aligned with the intro text; logos without frames: Stanford (`public/communities/stanford.png`, links to the ASES Summit) and Crafter Station's mark tinted in the ink (links to crafter.run/es). Hidden while the intro types; after a 0.4s pause the label and logos fade in and rise one after another.
- Sections table (`.legend`), same structure as the reference: 48px rows with number, name, dotted leader and role/years, IBM Plex Mono 12px in the ink. Row lines and leaders in Wimbledon white. Hover fills the row and draws a dashed "cloud" outline around the name. Rows: Projects (bold, current), Adara, Mibanco, Rappi; rows with `href` are links.
- Projects row (`app/projects-row.tsx`) expands in place: height 0 -> fixed `--projects-box` on a soft `linear()` spring, two white vertical lines frame it; on close the lines stay until the gap closes and the rows below settle with a small spring bounce. No reduced-motion override here (user's choice). Inside: 5 projects (Confio, Insider, Spotify Display, Active Satellite Guide, SF Tech Week Vlog) with 10s muted thumbnail loops in `public/projects/` (vertical 54×96, horizontal 120×76, framed with the coin's two white rings), title beside, description clamped to 2 lines. Videos load and play only while open.
- Intro links (Adara, Mibanco por WhatsApp, Rappi) use the reference's underline style; hover fill is solid Wimbledon white (`--link-highlight`). URLs are shared with the table via `urls` in `app/page.tsx`.
- "Talk with me" note (`app/talk-note.tsx`): a button off the coin's lower right. After Communities comes in, a short one-curve pen arrow is drawn out of the coin and the words are written left to right (Architects Daughter). Hover or focus shows the table's dashed cloud. Hover effect (`app/talk-fx/`) is built like the Eleven v4 hero on elevenlabs.io (inspected: OGL + a mouse-driven fluid sim used as a blur field over masked text, with grain): OGL (WebGL2), our own shaders, a stable-fluids sim whose dye blurs, smears and grains the words around the cursor. Loads on first hover, stops when settled (frame-based, so the last frame matches the DOM text exactly); skipped with reduced motion or without WebGL2. Tuning constants at the top of `engine.ts`.
- Talk modal (`app/talk-fx/talk-modal.tsx`, `transition.ts`): clicking the note runs Eleven v4's scene change. Eleven does it in Three.js r183 (inspected shaders: a circle opening from the screen centre with a fisheye on the new scene, ripples from a rounded-rect SDF refracting the frame, grain); we use Three.js 0.183 with our own shaders. The page is a snapshot (html-to-image, fonts embedded ahead on hover/focus, picture taken on click with `margin: 0` or it shifts); the last frame is the new scene untouched, so the swap to DOM does not jump. The modal is a `<dialog>` on the same green with Eleven's close control in site colours (ink circle, white cross, soft pill), centred; Escape closes with the same wave. Ripples start from the screen centre for now; later from the face. WebGL canvases are created per mount (a lost context cannot be reused after Fast Refresh). Social icons carry stroke/fill attributes so copies of them keep their look. Next: face from a depth+normal video (Eleven: real video turned into stacked depth/normal maps, drawn as points), Eleven v4 voice (`eleven_v4`), captions, 3 questions.
- Social links under the table (`app/social.tsx`): LinkedIn, GitHub, X, Email, 16px pen-stroke icons, 52px below the table as in the reference.
- Dev server note: Turbopack sometimes misses edits to `app/globals.css`; if the page shows old styles, re-save the file or restart `npm run dev`.
- Tried and dropped: Anthropic Ivory background with vertical guide lines; Roland-Garros clay (`#CC4E0E` with SVG noise texture); white `#E7E5D7` and mauve `#926699` text (too little contrast on the green).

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
