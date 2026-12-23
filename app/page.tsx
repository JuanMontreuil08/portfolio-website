import Image from "next/image";
import { Communities } from "./communities";
import { ProjectsRow } from "./projects-row";
import { Social } from "./social";
import { TalkModal } from "./talk-fx/talk-modal";
import { TalkNote } from "./talk-note";
import { Typewriter } from "./typewriter";

// Shared by the intro links and the table rows
const urls = {
  adara: "https://www.heyadara.com/",
  mibanco: "https://www.mibanco.com.pe/mibanco-por-whatsapp",
  rappi: "https://www.ycombinator.com/companies/rappi",
};

// Sections table rows after Projects (which is its own expandable row, see
// app/projects-row.tsx). `current` draws the name bolder, like the reference's
// current row. Year ranges use an en dash.
// A row with `href` is a link that opens in a new tab, as in the reference.
type Section = {
  name: string;
  current?: boolean;
  role?: string;
  years?: string;
  href?: string;
};

const sections: Section[] = [
  {
    name: "Adara",
    role: "CTO",
    years: "2026",
    href: urls.adara,
  },
  {
    name: "Mibanco",
    role: "Data Engineering",
    years: "2026",
    href: urls.mibanco,
  },
  {
    name: "Rappi",
    role: "Growth",
    years: "2022\u20132024",
    href: urls.rappi,
  },
];

export default function Home() {
  return (
    <main className="sheet">
      <header className="sheet-head">
        <div className="identity">
          <span className="coin">
            <span className="coin-face">
              <Image
                src="/images/coin-portrait.webp"
                alt="Juan Montreuil"
                width={84}
                height={84}
                preload
              />
            </span>
          </span>
          <div>
            <h1>Juan Montreuil</h1>
            <p className="location">Lima, Peru</p>
          </div>
          <TalkNote />
        </div>
        <Communities />
      </header>

      <section className="page-section prose" aria-label="Introduction">
        <Typewriter>
          <p>
            Hi! I&apos;m an AI engineer experienced in building data
            infrastructure and agentic workflows. Now, I&apos;m building{" "}
            <a href={urls.adara} target="_blank" rel="noopener noreferrer">
              Adara
            </a>
            , a voice AI companion for your Mac that turns what you say into
            finished work. Most recently, I worked on the core AI team behind{" "}
            <a href={urls.mibanco} target="_blank" rel="noopener noreferrer">
              Mibanco por WhatsApp
            </a>
            , and on the Growth team at{" "}
            <a href={urls.rappi} target="_blank" rel="noopener noreferrer">
              Rappi
            </a>{" "}
            (YC&nbsp;W16). You can find me playing football and tennis, running,
            traveling the world, tokenmaxxing, and exploring physical AI.
          </p>
        </Typewriter>
      </section>

      <section className="page-section" aria-labelledby="sections-heading">
        <h2 id="sections-heading" className="sr-only">
          Sections
        </h2>
        <ol className="legend">
          <ProjectsRow tag="01" />
          {sections.map(({ name, current, role, years, href }, i) => {
            const className = current ? "legend-row is-current" : "legend-row";
            const detail = role && years ? `${role}, ${years}` : undefined;
            const cells = (
              <>
                <span className="legend-tag" aria-hidden="true">
                  {String(i + 2).padStart(2, "0")}
                </span>
                <span className="legend-org">
                  <span className="legend-name">{name}</span>
                  <span className="legend-leader" aria-hidden="true" />
                </span>
                <span className="legend-detail">
                  {role && years && (
                    <>
                      {role},{" "}
                      <span className="legend-nowrap">{years}</span>
                    </>
                  )}
                </span>
              </>
            );
            return (
              <li key={name}>
                {href ? (
                  <a
                    className={className}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={detail ? `${name}, ${detail}` : name}
                  >
                    {cells}
                  </a>
                ) : (
                  <div className={className}>{cells}</div>
                )}
              </li>
            );
          })}
        </ol>
      </section>

      <footer className="sheet-sign">
        <Social />
      </footer>

      <TalkModal />
    </main>
  );
}
