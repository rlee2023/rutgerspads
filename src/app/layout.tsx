import type { Metadata } from "next";
import { Inter, Instrument_Sans } from "next/font/google";
import "./globals.css";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"], display: "swap" });
// Display face for the hero headline: a refined neo-grotesk, set at medium weight.
const display = Instrument_Sans({ variable: "--font-instrument", subsets: ["latin"], weight: ["500", "600"], display: "swap" });

export const metadata: Metadata = {
  // Resolves listing photos and other relative links in link previews.
  metadataBase: new URL("https://rurenteasy.co"),
  title: { default: "RutgersPads — Off-campus rentals in New Brunswick", template: "%s · RutgersPads" },
  description:
    "Search New Brunswick rentals near Rutgers: real photos, rent per person, legal occupancy, and walk times to College Ave.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${inter.variable} ${display.variable}`}>
      <body className="flex min-h-screen flex-col font-sans antialiased">
        <SiteHeader />
        <main className="flex-1">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
