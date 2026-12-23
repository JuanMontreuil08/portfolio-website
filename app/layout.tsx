import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import { Architects_Daughter, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";

// Same typefaces as the reference (madisonho.com): Architects Daughter for
// prose, IBM Plex Mono for titles and labels.
const architectsDaughter = Architects_Daughter({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-architect",
});

const plexMono = IBM_Plex_Mono({
  weight: ["400", "600"],
  subsets: ["latin"],
  variable: "--font-plex-mono",
});

export const metadata: Metadata = {
  title: "Juan Montreuil",
  description:
    "AI engineer building Adara, a voice AI companion for Mac. Previously on the core AI team behind Mibanco por WhatsApp and the Growth team at Rappi (YC W16).",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${architectsDaughter.variable} ${plexMono.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
