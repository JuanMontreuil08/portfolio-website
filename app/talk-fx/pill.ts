/*
 * The white pill that slides to the picked question in the Talk modal's bar,
 * moved like Eleven v4's sample bar (inspected: each end of the pill has its
 * own spring; the leading end is quick, the trailing end slower and a beat
 * late, so the pill stretches toward the new pick and then catches up; both
 * ends then pass through one more soft spring). Pressing the picked question
 * shrinks the pill a little around its centre.
 */
type Spring = { stiffness: number; damping: number; mass: number; delay?: number };

// Eleven's values
const LEAD: Spring = { stiffness: 760, damping: 31, mass: 0.3 };
const TRAIL: Spring = { stiffness: 430, damping: 30, mass: 0.5, delay: 0.025 };
const FOLLOW: Spring = { stiffness: 340, damping: 32, mass: 0.45 };
const PRESS = 0.98;
const SUBSTEPS = 4; // the lead spring is stiff; small steps keep it stable

type Edge = { target: number; a: number; av: number; b: number; bv: number; spring: Spring; wait: number };

const edge = (): Edge => ({ target: 0, a: 0, av: 0, b: 0, bv: 0, spring: LEAD, wait: 0 });

const pull = (x: number, v: number, to: number, s: Spring, dt: number) =>
  v + ((to - x) * s.stiffness - v * s.damping) / s.mass * dt;

export type Pill = {
  /** Slide to a button (instantly with `instant`, e.g. on resize). */
  select: (button: HTMLElement, instant?: boolean) => void;
  press: (on: boolean) => void;
  destroy: () => void;
};

export function createPill(pill: HTMLElement, still: boolean): Pill {
  const ends = [edge(), edge()]; // left, right, in px from the pill's container
  let press = 1;
  let raf = 0;
  let last = 0;

  const draw = () => {
    const [l, r] = ends;
    const half = ((r.b - l.b) / 2) * press;
    const mid = (l.b + r.b) / 2;
    pill.style.transform = `translateX(${mid - half}px)`;
    pill.style.width = `${Math.max(0, half * 2)}px`;
  };

  const tick = (now: number) => {
    const dt = Math.min((now - last) / 1000, 0.05) / SUBSTEPS;
    last = now;
    let moving = false;
    for (const e of ends) {
      for (let i = 0; i < SUBSTEPS; i++) {
        if (e.wait > 0) e.wait -= dt;
        else {
          e.av = pull(e.a, e.av, e.target, e.spring, dt);
          e.a += e.av * dt;
        }
        e.bv = pull(e.b, e.bv, e.a, FOLLOW, dt);
        e.b += e.bv * dt;
      }
      moving ||= Math.abs(e.target - e.b) > 0.01 || Math.abs(e.bv) > 0.01 || e.wait > 0;
    }
    draw();
    raf = moving ? requestAnimationFrame(tick) : 0;
  };

  const jump = (e: Edge, x: number) => Object.assign(e, { target: x, a: x, b: x, av: 0, bv: 0, wait: 0 });

  return {
    select(button, instant = false) {
      // layout box, unaffected by the bar's entrance scale or a pressed button
      const to = [button.offsetLeft, button.offsetLeft + button.offsetWidth];
      const [l, rt] = ends;
      if (instant || still) {
        jump(l, to[0]);
        jump(rt, to[1]);
      } else {
        const right = to[0] + to[1] >= l.target + rt.target;
        l.spring = right ? TRAIL : LEAD;
        rt.spring = right ? LEAD : TRAIL;
        for (const [i, e] of ends.entries()) {
          e.target = to[i];
          e.wait = e.spring.delay ?? 0;
        }
        if (!raf) {
          last = performance.now();
          raf = requestAnimationFrame(tick);
        }
      }
      pill.classList.add("is-on");
      draw();
    },
    press(on) {
      press = on ? PRESS : 1;
      draw();
    },
    destroy() {
      cancelAnimationFrame(raf);
    },
  };
}
