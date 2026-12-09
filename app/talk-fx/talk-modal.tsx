"use client";

import { useEffect, useRef } from "react";
import type { PageTransition } from "./transition";

/*
 * "Talk with me" modal. Clicking the note runs Eleven v4's scene change
 * (./transition.ts, Three.js): a snapshot of the page (html-to-image) gives
 * way to the modal's green through a circle that opens from the middle with
 * a fisheye, while ripples go out from the middle of the screen (where the
 * face will be). Then the modal opens on that same green. Closing (the X, or
 * Escape) runs the same change back. With reduced motion, or without
 * WebGL, the modal simply opens and closes.
 *
 * When the pointer or focus reaches the note, WebGL is set up and the fonts
 * for the snapshot are embedded ahead, so the click starts almost at once.
 */
const OPEN_MS = 950;
const CLOSE_MS = 800;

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
    if (!close) return;

    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    // A new canvas per mount: a WebGL context that was let go cannot be reused
    const canvas = document.createElement("canvas");
    canvas.className = "talk-wave";
    canvas.setAttribute("aria-hidden", "true");
    document.body.append(canvas);
    let fx: PageTransition | null | undefined;
    let fonts: Promise<string> | null = null;
    let waved = false; // the open ran the transition, so the close can too
    let busy = false;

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
        filter: (node) => !node.classList?.contains("talk-note-fx"),
      }).catch(() => null);
      return image && { image, rect };
    };

    const transition = async () => {
      if (fx !== undefined) return fx;
      const { createPageTransition } = await import("./transition");
      const style = getComputedStyle(document.body);
      fx = createPageTransition(canvas, { bg: rgb(style.backgroundColor) });
      return fx;
    };

    const open = async () => {
      if (busy || dialog.open) return;
      busy = true;
      const [page, gl] = still ? [null, null] : await Promise.all([snapshot(), transition()]);
      waved = Boolean(page && gl);
      if (page && gl) {
        gl.setPage(page.image, page.rect);
        document.documentElement.classList.add("is-talk-wave");
        await gl.play({ to: "modal", duration: OPEN_MS });
      }
      dialog.showModal();
      document.documentElement.classList.remove("is-talk-wave");
      busy = false;
    };

    const shut = async () => {
      if (busy || !dialog.open) return;
      busy = true;
      const gl = waved ? fx : null;
      if (gl) {
        document.documentElement.classList.add("is-talk-wave");
        dialog.close();
        await gl.play({ to: "page", duration: CLOSE_MS });
        document.documentElement.classList.remove("is-talk-wave");
      } else {
        dialog.close();
      }
      waved = false;
      button.focus({ preventScroll: true });
      busy = false;
    };

    const warm = () => {
      if (still) return;
      void loadFonts();
      void transition();
    };
    const onCancel = (e: Event) => {
      e.preventDefault();
      void shut();
    };
    const onOpen = () => void open();
    const onClose = () => void shut();

    button.addEventListener("pointerenter", warm);
    button.addEventListener("focus", warm);
    button.addEventListener("click", onOpen);
    close.addEventListener("click", onClose);
    dialog.addEventListener("cancel", onCancel);
    return () => {
      button.removeEventListener("pointerenter", warm);
      button.removeEventListener("focus", warm);
      button.removeEventListener("click", onOpen);
      close.removeEventListener("click", onClose);
      dialog.removeEventListener("cancel", onCancel);
      fx?.destroy();
      canvas.remove();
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
      </div>
    </dialog>
  );
}
