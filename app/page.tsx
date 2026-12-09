import { Typewriter } from "./typewriter";

export default function Home() {
  return (
    <main className="sheet">
      <section className="page-section prose" aria-label="Introduction">
        <Typewriter>
          <p>
            Hi! I&apos;m an AI engineer experienced in building data
            infrastructure and agentic workflows. Now, I&apos;m building Adara,
            a voice-first Notion: create docs, sheets and workflows just by
            speaking. Most recently, I worked on the core AI team behind
            Mibanco por WhatsApp, and on the Growth team at Rappi (YC&nbsp;W16). You
            can find me playing football and tennis, running, traveling the
            world, tokenmaxxing, and exploring physical AI.
          </p>
        </Typewriter>
      </section>
    </main>
  );
}
