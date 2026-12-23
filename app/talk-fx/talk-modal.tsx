"use client";

import { useEffect, useRef } from "react";
import type { Face } from "./face";
import { createPill } from "./pill";
import type { PageTransition } from "./transition";

/*
 * "Talk with me" modal. Clicking the note starts the welcome (an Eleven v4
 * voice, inside the face video) and runs Eleven v4's scene change
 * (./transition.ts, Three.js): a snapshot of the page (html-to-image) gives
 * way to the talking face (./face.ts) through a circle that opens from the
 * middle with a strong fisheye, while the face flies in from the back. Then
 * the modal opens and the same canvas, moved into it, keeps drawing the face.
 * Closing (the X, or Escape) runs the change back. With reduced motion, or
 * without WebGL, the modal simply opens and closes, and only the voice plays.
 *
 * When the pointer or focus reaches the note, WebGL is set up, the video
 * starts loading and the fonts for the snapshot are embedded ahead, so the
 * click starts almost at once. Touch screens have no hover, so there the same
 * is done once the intro has typed (not with the browser's data saver on).
 */
const CHANGE_MS = 600; // Eleven's transition duration, both ways
const READY_MS = 3000; // longest wait for the video before opening anyway
const WELCOME = "/talk/welcome.mp4";
const COLORS = "/talk/colors.jpg";
// The options in the bar, each with its packed clip. "Intro" is the welcome,
// marked on open while it plays.
const QUESTIONS = [
  { label: "Intro", src: WELCOME },
  { label: "Your most unforgettable experience?", src: "/talk/experience.mp4" },
];

type Stage = { fx: PageTransition; face: Face };

const rgb = (css: string): [number, number, number] => {
  const [r, g, b] = css.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0];
  return [r / 255, g / 255, b / 255];
};

export function TalkModal() {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    const button = document.querySelector<HTMLElement>(".talk-note");
    const sheet = document.querySelector<HTMLElement>(".sheet");
    if (!dialog || !button || !sheet) return;
    const close = dialog.querySelector<HTMLButtonElement>(".talk-modal-close");
    const pillEl = dialog.querySelector<HTMLElement>(".talk-bar-pill");
    if (!close || !pillEl) return;
    const options = [...dialog.querySelectorAll<HTMLButtonElement>(".talk-bar-option")];

    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    // A new canvas per mount: a WebGL context that was let go cannot be reused
    const canvas = document.createElement("canvas");
    canvas.className = "talk-wave";
    canvas.setAttribute("aria-hidden", "true");
    document.body.append(canvas);
    // The face video carries the voice; it plays even with no face drawn
    const video = document.createElement("video");
    video.playsInline = true;
    video.preload = "auto"; // a play() paused at once may not load a frame by itself
    let audio: { ctx: AudioContext; analyser: AnalyserNode; data: Float32Array<ArrayBuffer> } | null =
      null;
    let gl: Stage | null = null;
    let staging: Promise<Stage | null> | null = null;
    let raf = 0;
    let fonts: Promise<string> | null = null;
    let waved = false; // the open ran the transition, so the close can too
    let pictured = ""; // window size the page's picture was taken at
    let busy = false;
    let picked = -1;
    const pill = createPill(pillEl, still);

    // The slow part of a snapshot is embedding the fonts; that is done ahead
    // (on hover or focus), and the picture itself is taken on click.
    const loadFonts = () =>
      (fonts ??= import("html-to-image")
        .then(({ getFontEmbedCSS }) => getFontEmbedCSS(sheet))
        .catch(() => ""));

    const snapshot = async () => {
      const [{ toCanvas }, fontEmbedCSS] = await Promise.all([
        import("html-to-image"),
        loadFonts(),
      ]);
      // The hover effect draws the words in its own canvas; stop it so the
      // page shows them as text
      button.classList.remove("is-fx");
      const rect = sheet.getBoundingClientRect();
      const image = await toCanvas(sheet, {
        pixelRatio: Math.min(devicePixelRatio || 1, 2),
        backgroundColor: getComputedStyle(document.body).backgroundColor,
        fontEmbedCSS,
        // The copy keeps the page's computed auto margins, which would shift
        // it inside a picture only as wide as the page
        style: { margin: "0" },
        // html-to-image 1.x copies font-size 0.1px smaller, enough to break the
        // intro's lines elsewhere than the page does. `font` carries the real
        // size. Fixed in 2.x, which cannot take this page's picture yet (2.3.3).
        includeStyleProperties: [
          "font",
          ...Array.from(getComputedStyle(sheet)).filter((name) => name !== "font-size"),
        ],
        // The page only: not this modal, which is inside the sheet, nor the
        // hover effect's canvas
        filter: (node) => node !== dialog && !node.classList?.contains("talk-note-fx"),
      }).catch(() => null);
      return image && { image, rect };
    };

    const windowSize = () => `${innerWidth}x${innerHeight}`;
    const setPage = (stg: Stage, page: { image: HTMLCanvasElement; rect: DOMRect }) => {
      stg.fx.setPage(page.image, page.rect);
      pictured = windowSize();
    };

    // Every open starts with the welcome
    const load = (src = WELCOME) => {
      if (video.getAttribute("src") !== src) video.src = src;
    };

    // Set up once, also when asked again while it is still loading; after a
    // failed download the next call tries again
    const stage = () =>
      (staging ??= setUp().catch(() => {
        staging = null;
        return null;
      }));
    const setUp = async () => {
      const [{ createPageTransition }, { createFace }] = await Promise.all([
        import("./transition"),
        import("./face"),
      ]);
      const bg = rgb(getComputedStyle(document.body).backgroundColor);
      const fx = createPageTransition(canvas, { bg });
      gl = fx && { fx, face: createFace(fx.renderer, video, COLORS, level, bg) };
      return gl;
    };

    // Sound may only be allowed from the click, so the video and the audio
    // context are unlocked there, before any await
    const unlock = () => {
      load();
      if (!audio) {
        try {
          const ctx = new AudioContext();
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 1024;
          ctx.createMediaElementSource(video).connect(analyser);
          analyser.connect(ctx.destination);
          audio = { ctx, analyser, data: new Float32Array(analyser.fftSize) };
        } catch {
          // no level for the rings; the video still plays its sound
        }
      }
      void audio?.ctx.resume();
      void video.play().catch(() => {});
      video.pause();
    };

    const ready = () =>
      video.readyState >= 2 || video.error
        ? null
        : new Promise((done) => {
            // canplay, not loadeddata: once the welcome has ended, playing it
            // again seeks back and the frame is only ready again after that
            video.addEventListener("canplay", done, { once: true });
            video.addEventListener("error", done, { once: true });
            setTimeout(done, READY_MS);
          });

    // The welcome starts as the face comes on screen
    const speak = () => {
      video.currentTime = 0;
      void video.play().catch(() => {});
    };

    // Loudness of the voice (RMS), which sets off the face's rings
    const level = () => {
      if (!audio) return 0;
      audio.analyser.getFloatTimeDomainData(audio.data);
      let sum = 0;
      for (const v of audio.data) sum += v * v;
      return Math.sqrt(sum / audio.data.length);
    };

    const live = () => {
      gl?.face.render(null);
      raf = requestAnimationFrame(live);
    };
    const onResize = () => {
      gl?.fx.renderer.setSize(innerWidth, innerHeight);
      if (picked >= 0) pill.select(options[picked], true);
    };

    // A question: the pill slides to it and the face gives its answer
    const mark = (i: number, instant = false) => {
      picked = i;
      pill.select(options[i], instant);
      // on a phone the options scroll; keep the picked one in view
      options[i].scrollIntoView({
        inline: "nearest",
        block: "nearest",
        behavior: instant || still ? "instant" : "smooth",
      });
      options.forEach((o, j) => o.setAttribute("aria-pressed", String(j === i)));
    };
    const pick = async (i: number) => {
      if (busy || !dialog.open) return;
      mark(i);
      video.pause();
      load(QUESTIONS[i].src);
      await ready();
      if (picked === i && dialog.open) speak();
    };

    const open = async () => {
      if (busy || dialog.open) return;
      busy = true;
      unlock();
      try {
        const [page, stg] = still
          ? [null, null]
          : await Promise.all([snapshot(), stage(), ready()]);
        waved = Boolean(page && stg);
        if (page && stg) {
          setPage(stg, page);
          document.documentElement.classList.add("is-talk-wave");
          speak();
          stg.face.show(true);
          await stg.fx.play({ to: "modal", scene: stg.face.render, duration: CHANGE_MS });
        }
        dialog.showModal();
        mark(0, true); // the Intro, which is what plays on open
        if (!waved) {
          speak();
          stg?.face.show(true);
        }
        if (stg) {
          dialog.prepend(canvas); // the top layer hides anything outside the dialog
          onResize();
          live();
        }
      } finally {
        document.documentElement.classList.remove("is-talk-wave");
        busy = false;
      }
    };

    const shut = async () => {
      if (busy || !dialog.open) return;
      busy = true;
      video.pause();
      let stg = waved ? gl : null;
      waved = false;
      // A turned phone or a resized window lays the page out again under the
      // modal, so its picture is taken again
      if (stg && pictured !== windowSize()) {
        const page = await snapshot().catch(() => null);
        if (page) setPage(stg, page);
        else stg = null;
      }
      cancelAnimationFrame(raf);
      try {
        if (stg) document.documentElement.classList.add("is-talk-wave");
        document.body.append(canvas);
        dialog.close();
        if (stg) {
          stg.face.show(false);
          await stg.fx.play({ to: "page", scene: stg.face.render, duration: CHANGE_MS });
        }
      } finally {
        document.documentElement.classList.remove("is-talk-wave");
        button.focus({ preventScroll: true });
        busy = false;
      }
    };

    const warm = () => {
      load();
      if (still) return;
      void loadFonts();
      void stage();
    };
    const onCancel = (e: Event) => {
      e.preventDefault();
      void shut();
    };
    const onOpen = () => void open();
    const onClose = () => void shut();
    // Pressing the picked question squeezes the pill a little, as Eleven's does
    const onPress = (e: PointerEvent) => {
      if (e.currentTarget === options[picked]) pill.press(true);
    };
    const onRelease = () => pill.press(false);
    const optionListeners = options.map((o, i) => {
      const onPick = () => void pick(i);
      const pairs = [
        ["click", onPick],
        ["pointerdown", onPress],
        ["pointerup", onRelease],
        ["pointerleave", onRelease],
        ["pointercancel", onRelease],
      ] as const;
      for (const [type, fn] of pairs) o.addEventListener(type, fn as EventListener);
      return () => {
        for (const [type, fn] of pairs) o.removeEventListener(type, fn as EventListener);
      };
    });

    const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
    if (matchMedia("(hover: none)").matches && !connection?.saveData) {
      if (document.querySelector(".typewriter.is-typed")) warm();
      else addEventListener("intro-typed", warm, { once: true });
    }
    button.addEventListener("pointerenter", warm);
    button.addEventListener("focus", warm);
    button.addEventListener("click", onOpen);
    close.addEventListener("click", onClose);
    dialog.addEventListener("cancel", onCancel);
    addEventListener("resize", onResize);
    return () => {
      removeEventListener("resize", onResize);
      removeEventListener("intro-typed", warm);
      cancelAnimationFrame(raf);
      optionListeners.forEach((off) => off());
      pill.destroy();
      button.removeEventListener("pointerenter", warm);
      button.removeEventListener("focus", warm);
      button.removeEventListener("click", onOpen);
      close.removeEventListener("click", onClose);
      dialog.removeEventListener("cancel", onCancel);
      if (dialog.open) dialog.close();
      document.documentElement.classList.remove("is-talk-wave");
      gl?.face.destroy();
      gl?.fx.destroy();
      canvas.remove();
      video.pause();
      video.removeAttribute("src");
      void audio?.ctx.close();
    };
  }, []);

  return (
    <dialog ref={dialogRef} className="talk-modal" aria-label="Talk with me">
      <div className="talk-modal-bar">
        <button type="button" className="talk-modal-close" aria-label="Close">
          <svg viewBox="0 0 16 16" width={16} height={16} aria-hidden="true">
            <path d="M3.5 3.5l9 9m0-9l-9 9" />
          </svg>
        </button>
        <div className="talk-bar-options">
          <span className="talk-bar-pill" aria-hidden="true" />
          {QUESTIONS.map((q) => (
            <button key={q.label} type="button" className="talk-bar-option" aria-pressed="false">
              {q.label}
            </button>
          ))}
        </div>
      </div>
    </dialog>
  );
}
