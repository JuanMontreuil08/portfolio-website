"use client";

import { useEffect, useRef } from "react";
import type { TalkFx } from "./engine";

/*
 * Mounts the WebGL hover effect (./engine.ts) over the "Talk with me" words.
 * Nothing loads until the first hover: then OGL is imported, the words are
 * drawn into a texture at the exact place of the DOM text, and while the
 * effect runs the canvas stands in for the text (.talk-note.is-fx). Once the
 * pointer has been still or away for enough frames for the blur to settle, the
 * loop stops and the DOM text shows again. Skipped with reduced motion, while
 * the note is still being written, and where WebGL2 is not available.
 */
const PAD = 28; // CSS px of room around the words for the blur to spread
// Frames without input before the loop stops: the field fades per frame
// (0.963^150 < 0.004), so by then the canvas matches the DOM text exactly.
const SETTLE_FRAMES = 150;

export function TalkNoteFx() {
  const markRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const button = markRef.current?.closest<HTMLElement>(".talk-note");
    const words = button?.querySelector<HTMLElement>(".talk-note-text");
    if (!button || !words) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // A new canvas per mount: a WebGL context that was let go cannot be reused
    const canvas = document.createElement("canvas");
    canvas.className = "talk-note-fx";
    canvas.setAttribute("aria-hidden", "true");
    button.append(canvas);

    let fx: TalkFx | null | undefined; // undefined: not loaded yet
    let loading: Promise<void> | null = null;
    let frame = 0;
    let idleFrames = 0;
    let box = { left: 0, top: 0, width: 0, height: 0 };
    let last: { x: number; y: number } | null = null;

    const load = () =>
      (loading ??= import("./engine").then(({ createTalkFx }) => {
        const rgb = getComputedStyle(button).color.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0];
        fx = createTalkFx(canvas, [rgb[0] / 255, rgb[1] / 255, rgb[2] / 255]);
      }));

    // Place the canvas around the words and paint them where the DOM has them
    const layout = () => {
      if (!fx) return;
      const range = document.createRange();
      range.selectNodeContents(words);
      const text = range.getBoundingClientRect();
      const host = button.getBoundingClientRect();
      const left = Math.floor(text.left - host.left - PAD);
      const top = Math.floor(text.top - host.top - PAD);
      const width = Math.ceil(text.width + 2 * PAD);
      const height = Math.ceil(text.height + 2 * PAD);
      Object.assign(canvas.style, {
        left: `${left}px`,
        top: `${top}px`,
        width: `${width}px`,
        height: `${height}px`,
      });
      box = { left: host.left + left, top: host.top + top, width, height };
      fx.resize(width, height);

      const style = getComputedStyle(words);
      fx.setText((ctx) => {
        ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        ctx.fillStyle = "#fff";
        ctx.textBaseline = "alphabetic";
        const m = ctx.measureText(words.textContent ?? "");
        ctx.fillText(
          words.textContent ?? "",
          text.left - box.left,
          text.top - box.top + m.fontBoundingBoxAscent,
        );
      });
    };

    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      button.classList.remove("is-fx");
      last = null;
    };

    const tick = (time: number) => {
      if (!fx) return;
      if (++idleFrames > SETTLE_FRAMES) return stop();
      fx.render(time);
      frame = requestAnimationFrame(tick);
    };

    const onMove = (e: PointerEvent) => {
      if (!fx) return;
      const x = e.clientX - box.left;
      const y = e.clientY - box.top;
      const dx = last ? e.clientX - last.x : 0;
      const dy = last ? e.clientY - last.y : 0;
      last = { x: e.clientX, y: e.clientY };
      fx.pointer(x, y, dx, dy);
      idleFrames = 0;
    };

    const ready = () =>
      !document.querySelector(".typewriter.is-typing") &&
      words.getAnimations().length === 0;

    const onEnter = async (e: PointerEvent) => {
      if (!ready()) return;
      await load();
      if (!fx) return;
      if (!frame) {
        layout();
        frame = requestAnimationFrame(tick);
      }
      // also when the loop was still running: the Talk modal hides the effect
      // (removes the class) while it takes its snapshot
      button.classList.add("is-fx");
      onMove(e);
    };

    const onLeave = () => {
      last = null;
    };

    button.addEventListener("pointerenter", onEnter);
    button.addEventListener("pointermove", onMove);
    button.addEventListener("pointerleave", onLeave);
    return () => {
      button.removeEventListener("pointerenter", onEnter);
      button.removeEventListener("pointermove", onMove);
      button.removeEventListener("pointerleave", onLeave);
      stop();
      fx?.destroy();
      canvas.remove();
    };
  }, []);

  // Only marks the place in the button; the canvas is added by the effect
  return <span ref={markRef} hidden />;
}
