"use client";

import { useEffect, useRef, useState } from "react";
import { GitHubMark } from "./social";

/*
 * The "Projects" row of the sections table. Clicking it opens a framed space
 * between Projects and the next row: the gap opens on a soft spring and two
 * white vertical lines draw down from the row. Clicking again closes the gap
 * with the lines still framing it, and the rows below settle with a small
 * spring bounce.
 *
 * Inside, each project is a small looping video (kept in its own vertical or
 * horizontal shape) with the title beside it and a two-line description below
 * the title. Videos only load and play while the space is open.
 *
 * "idle" is the first, never-opened state, so the bounce only plays after a
 * real close.
 */

type Project = {
  title: string;
  description: string;
  media: string; // /projects/<media>.mp4 and .webp
  shape: "vertical" | "horizontal";
  repo?: string; // GitHub icon beside the title, opens in a new tab
};

const projects: Project[] = [
  {
    title: "WALL•E",
    description:
      "An obstacle-avoiding car on Arduino Uno, coded in C++, with the circuit designed alongside Codex.",
    media: "walle",
    shape: "vertical",
  },
  {
    title: "Confio",
    description:
      "A voice-first AI companion for older adults: search the web, call family, text and share photos.",
    media: "confio",
    repo: "https://github.com/JuanMontreuil08/confio",
    shape: "vertical",
  },
  {
    title: "Insider",
    description:
      "Turns short videos about San Francisco into private context for Hermes Agent, through MCP.",
    media: "insider",
    repo: "https://github.com/JuanMontreuil08/insider",
    shape: "horizontal",
  },
  {
    title: "Spotify Display",
    description:
      "An ESP32 display that shows what is playing on Spotify, with a button to play or pause.",
    media: "spotify-display",
    shape: "vertical",
  },
  {
    title: "Active Satellite Guide",
    description:
      "An interactive guide to 16,000+ active satellites: search one and see its position and ground track.",
    media: "satellite-guide",
    repo: "https://github.com/JuanMontreuil08/openspace",
    shape: "horizontal",
  },
  {
    title: "SF Tech Week Vlog",
    description:
      "My SF Tech Week vlog, cut and assembled by Vizard Agent from my prompts.",
    media: "sf-tech-week-vlog",
    shape: "vertical",
  },
];

export function ProjectsRow({ tag }: { tag: string }) {
  const [state, setState] = useState<"idle" | "open" | "closed">("idle");
  const open = state === "open";
  const listRef = useRef<HTMLUListElement>(null);

  // CSS cannot animate to height: auto in every browser yet, so the list's
  // height is measured, and measured again whenever its content or width changes
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const observer = new ResizeObserver(([entry]) => {
      list.parentElement?.style.setProperty(
        "--projects-box",
        `${entry.borderBoxSize[0].blockSize}px`,
      );
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, []);

  // Play the videos only while the space is open
  useEffect(() => {
    const videos = listRef.current?.querySelectorAll("video") ?? [];
    videos.forEach((video) => {
      if (open) video.play().catch(() => {});
      else video.pause();
    });
  }, [open]);

  return (
    <li className="legend-projects" data-state={state}>
      <button
        type="button"
        className="legend-row is-current"
        aria-expanded={open}
        aria-controls="projects-panel"
        onClick={() => setState(open ? "closed" : "open")}
      >
        <span className="legend-tag" aria-hidden="true">
          {tag}
        </span>
        <span className="legend-org">
          <span className="legend-name">Projects</span>
          <span className="legend-leader" aria-hidden="true" />
        </span>
        <span className="legend-detail" />
      </button>
      <div
        id="projects-panel"
        className="legend-panel"
        role="region"
        aria-label="Projects"
        inert={!open}
      >
        <ul className="legend-box" ref={listRef}>
          {projects.map(({ title, description, media, shape, repo }) => (
            <li key={title} className="project">
              <span className={`project-frame is-${shape}`}>
                <video
                  className="project-media"
                  src={`/projects/${media}.mp4`}
                  poster={`/projects/${media}.webp`}
                  muted
                  loop
                  playsInline
                  preload="none"
                  aria-hidden="true"
                />
              </span>
              <div className="project-text">
                <h3 className="project-title">
                  {title}
                  {repo && (
                    <a
                      className="social-link project-repo"
                      href={repo}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${title} on GitHub`}
                      title="GitHub"
                    >
                      <svg
                        className="social-mark"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                      >
                        <g className="pen">
                          <GitHubMark />
                        </g>
                      </svg>
                    </a>
                  )}
                </h3>
                <p className="project-description">{description}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </li>
  );
}
