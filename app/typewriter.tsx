import type { ReactNode } from "react";

/*
 * Typewriter effect, same technique as the reference (madisonho.com):
 * the full text is laid out from the start, so nothing reflows. The untyped
 * part is hidden with the CSS Custom Highlight API (::highlight(untyped)) and
 * a thin caret is moved character by character over --dur-type. A key press or
 * click finishes it at once. With prefers-reduced-motion, or in browsers
 * without CSS.highlights, the text simply shows.
 *
 * The script is inline so it runs while the HTML is parsed, before the first
 * paint, so the text never flashes fully visible first.
 */
const script = `(function (s) {
  var root = s.parentElement, caret = root.querySelector(".typewriter-caret");
  var done = function () { root.classList.remove("is-typing"); root.classList.add("is-typed"); };
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || !("highlights" in CSS)) return done();
  var chars = [], walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (var n = walker.nextNode(); n; n = walker.nextNode())
    if (n.parentElement !== s) for (var i = 0; i < n.length; i++) chars.push([n, i]);
  if (!chars.length) return done();
  var hidden = new Range(), last = chars[chars.length - 1];
  hidden.setStart(chars[0][0], 0); hidden.setEnd(last[0], last[1] + 1);
  var hl = CSS.highlights.get("untyped") || new Highlight();
  hl.add(hidden); CSS.highlights.set("untyped", hl);
  root.classList.add("is-typing");
  var d = getComputedStyle(root).getPropertyValue("--dur-type").trim();
  var total = parseFloat(d) * (d.endsWith("ms") ? 1 : 1000) || 5000;
  var probe = new Range(), start = 0, frame = 0;
  var place = function (k) {
    var c = chars[Math.max(0, k - 1)];
    probe.setStart(c[0], c[1]); probe.setEnd(c[0], c[1] + 1);
    var rects = probe.getClientRects(), r = rects[rects.length - 1];
    if (!r) return;
    var box = root.getBoundingClientRect();
    caret.style.translate = ((k ? r.right : r.left) - box.left) + "px " + (r.top - box.top + 0.2 * r.height) + "px";
    caret.style.height = 0.56 * r.height + "px";
  };
  var finish = function () {
    cancelAnimationFrame(frame); hl.delete(hidden);
    removeEventListener("keydown", finish); removeEventListener("pointerdown", finish);
    place(chars.length); done();
  };
  var tick = function (t) {
    start = start || t;
    var k = Math.min(chars.length, Math.floor((t - start) / total * chars.length));
    if (k >= chars.length) return finish();
    hidden.setStart(chars[k][0], chars[k][1]); place(k);
    frame = requestAnimationFrame(tick);
  };
  addEventListener("keydown", finish); addEventListener("pointerdown", finish);
  place(0); frame = requestAnimationFrame(tick);
})(document.currentScript);`;

export function Typewriter({ children }: { children: ReactNode }) {
  return (
    // The inline script changes these classes and styles before hydration.
    <div className="typewriter" suppressHydrationWarning>
      {children}
      <span className="typewriter-caret" aria-hidden="true" suppressHydrationWarning />
      <script dangerouslySetInnerHTML={{ __html: script }} />
    </div>
  );
}
