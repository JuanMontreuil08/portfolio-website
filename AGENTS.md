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
- Talk modal (`app/talk-fx/talk-modal.tsx`, `transition.ts`): clicking the note runs Eleven v4's scene change. Eleven does it in Three.js r183 (inspected shaders: a circle opening from the screen centre with a fisheye on the new scene, ripples from a rounded-rect SDF refracting the frame, grain); we use Three.js 0.183 with our own shaders. The page is a snapshot (html-to-image, fonts embedded ahead on hover/focus, picture taken on click with `margin: 0` or it shifts); the last frame is the new scene untouched, so the swap to DOM does not jump. The modal is a `<dialog>` on the same green with Eleven's close control in site colours (ink circle, white cross, soft pill), centred; Escape closes with the same wave. Ripples start from the face. WebGL canvases are created per mount (a lost context cannot be reused after Fast Refresh). Social icons carry stroke/fill attributes so copies of them keep their look.
- Talking face (`app/talk-fx/face.ts`, `public/talk/welcome.mp4`, `public/talk/colors.jpg`): built like Eleven v4's `particleGrid` (inspected settings: 200×112 points, 45° camera at z 5, depth near -0.5 / far -4.2, fade -1.7 / -3.5, point size 5 at 1080px, rest alpha 0.1, light (0,-1,0.45) moved by the mouse ×(4,0.75), ambient 0.35 / diffuse 2.5 / spec 0.5^80, scan 10/0.3/4, voice rings, mouse flowmap 256² with 0.98 dissipation). Points are faint at rest; the mouse trail and voice rings lift them to full opacity, which shows the colour map (ours: soft streaks in Stanford cardinal reds, #8C1515, like Eleven's coral/green `V4-16-9_2.png`). Coming in the head flies z -5 -> 0 (power3), feather 0.5 -> 0.2, alpha 0 -> 1. Source: AI bust (Gemini) animated with Hedra Omnihuman 1.5 on the welcome audio (Juan's cloned voice, Eleven v4), cropped tight (head ≈ half the width, as Eleven frames it), packed in Eleven's layout: depth on top (Depth Anything V2 Small, gray, 1 = near), normal map below (from depth plus the clip's high-passed brightness, so eyes, glasses and brows read); the voice is its audio track. Regenerate with `scripts/talk-face/pack.py` (clip, crop, output) and `scripts/talk-face/colors.py`. Transition (`transition.ts`) uses Eleven's `particlesComposite` values: 0.6s, power2 out/in, circle cubic-in to 1.8, fisheye strength 5 to 0 (turns the scene inside out near the rim), page zoom 1-0.2p. Tried and dropped: features drawn in opaque ink from an extra brightness band (looked like a mask), purple/white colour map (cardinal red reads stronger on the green), ripples from the face (Eleven has none here). The video and audio context are unlocked in the click (video preloads on hover); the open waits for `canplay` (not `loadeddata`, which never fires again after the clip has ended; max 3s); the voice starts with the transition; the canvas moves into the dialog while open (top layer). With reduced motion only the voice plays. Next: captions with word timings (Eleven masks the trail/rings in a band behind them), 3 question bubbles with answers.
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
