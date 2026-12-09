/*
 * "Talk with me" note: a whiteboard-style annotation off the lower right of
 * the portrait coin. Once the intro has typed and Communities has come in, a
 * wavy pen line is drawn out of the coin, ends in a small arrowhead, and then
 * "Talk with me" is written in the prose typeface (see .talk-note in
 * globals.css). On hover the words dissolve into a grainy blur around the
 * cursor (./talk-fx). It is a button; what it opens comes in a later step.
 */
import { TalkNoteFx } from "./talk-fx/talk-note-fx";

export function TalkNote() {
  return (
    <button type="button" className="talk-note">
      <svg
        className="talk-note-line"
        viewBox="0 0 54 26"
        width={54}
        height={26}
        aria-hidden="true"
      >
        <path
          className="talk-note-stroke"
          pathLength={1}
          d="M2 2c2 12 10 18 22 18s20-2 26-2"
        />
        <path
          className="talk-note-tip"
          pathLength={1}
          d="M44.5 14l5.5 4-5.5 4"
        />
      </svg>
      <span className="talk-note-text">Talk with me</span>
      <TalkNoteFx />
    </button>
  );
}
