/*
 * Social links row, same as the reference (madisonho.com): four 16px
 * line icons drawn with a "pen" stroke, 24px apart, each in a 44px tap area.
 * Hover grows the icon a little; the native tooltip shows the name.
 */

// Hand-drawn wobble on the icon strokes, as in the reference
function PenFilter() {
  return (
    <svg
      width="0"
      height="0"
      aria-hidden="true"
      style={{ position: "absolute" }}
    >
      <defs>
        <filter id="pen" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.035"
            numOctaves={2}
            seed={7}
            result="noise"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="noise"
            scale={1.6}
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </defs>
    </svg>
  );
}

// An icon's frame and pen. The look of the strokes is in SVG attributes, not in
// the stylesheet: the picture of the page for the Talk modal (html-to-image)
// copies an SVG as it is, without the CSS rules for what is inside it.
export function PenIcon({ children }: { children: React.ReactNode }) {
  return (
    <svg className="social-mark" viewBox="0 0 24 24" aria-hidden="true">
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth={1.4}
        strokeLinecap="round"
        strokeLinejoin="round"
        filter="url(#pen)"
      >
        {children}
      </g>
    </svg>
  );
}

// Also used beside the projects that have a public repo (app/projects-row.tsx)
export function GitHubMark() {
  return (
    <path vectorEffect="non-scaling-stroke" d="M15 21v-3.5a4.2 4.2 0 0 0-1-3c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2.5 5 2.5 5 2.5c-.3 1.15-.3 2.35 0 3.5A5.4 5.4 0 0 0 4 9.5c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85V21M9 18c-4.5 2-5-2-7-2" />
  );
}

type Link = { label: string; href: string; mark: React.ReactNode };

const links: Link[] = [
  {
    label: "LinkedIn",
    href: "https://www.linkedin.com/in/juan-montreuil/",
    mark: (
      <>
        <rect vectorEffect="non-scaling-stroke" x="3" y="3" width="18" height="18" rx="3.5" />
        <path vectorEffect="non-scaling-stroke" d="M8 10.5V17M11.5 17v-6.5M11.5 13.5c0-1.8 1.2-3 2.8-3s2.7 1.2 2.7 3V17" />
        <circle fill="currentColor" stroke="none" cx="8" cy="7.4" r="1.1" />
      </>
    ),
  },
  {
    label: "GitHub",
    href: "https://github.com/JuanMontreuil08",
    mark: <GitHubMark />,
  },
  {
    label: "X (Twitter)",
    href: "https://x.com/yeiyeiai",
    mark: <path vectorEffect="non-scaling-stroke" d="M4 4h4.5L20 20h-4.5zM19.5 4l-6.2 6.6M10.7 13.4 4.5 20" />,
  },
  {
    label: "Email",
    href: "mailto:juanmontreuil71@gmail.com",
    mark: (
      <>
        <rect vectorEffect="non-scaling-stroke" x="3" y="5.5" width="18" height="13" rx="1.5" />
        <path vectorEffect="non-scaling-stroke" d="M4 6.8 12 12.5l8-5.7" />
      </>
    ),
  },
];

export function Social() {
  return (
    <>
      <PenFilter />
      <ul className="social" aria-label="Elsewhere">
        {links.map(({ label, href, mark }) => {
          const external = href.startsWith("http");
          return (
            <li key={label}>
              <a
                className="social-link"
                href={href}
                aria-label={label}
                title={label}
                {...(external && {
                  target: "_blank",
                  rel: "noopener noreferrer",
                })}
              >
                <PenIcon>{mark}</PenIcon>
              </a>
            </li>
          );
        })}
      </ul>
    </>
  );
}
