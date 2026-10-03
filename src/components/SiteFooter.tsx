import Link from "next/link";
import Logo from "./Logo";
import { LANDLORD } from "@/lib/rentals";

export default function SiteFooter() {
  return (
    <footer className="bg-scarlet text-white">
      <div className="mx-auto grid max-w-[1440px] gap-8 px-4 py-10 sm:grid-cols-[1fr_auto_auto] sm:px-6">
        <div className="space-y-3">
          <Logo className="text-2xl" onRed />
          <p className="max-w-sm text-sm text-white/90">
            Student rentals at Rutgers–New Brunswick, listed by {LANDLORD.name}.
          </p>
          <p className="max-w-sm text-sm text-white/90">
            Availability can change fast — confirm with {LANDLORD.agent} by texting{" "}
            <a href={LANDLORD.smsHref} className="font-medium text-white underline underline-offset-2 hover:text-white/75">
              {LANDLORD.phone}
            </a>{" "}
            or emailing{" "}
            <a href={`mailto:${LANDLORD.email}`} className="font-medium text-white underline underline-offset-2 hover:text-white/75">
              {LANDLORD.email}
            </a>
            .
          </p>
        </div>
        <div className="space-y-2 text-sm">
          <p className="font-semibold">Browse</p>
          <Link href="/rentals" className="block text-white/90 underline-offset-2 hover:text-white hover:underline">All rentals</Link>
          <Link href="/rentals?house=1" className="block text-white/90 underline-offset-2 hover:text-white hover:underline">Whole houses</Link>
          <Link href="/rentals?sort=walk_asc" className="block text-white/90 underline-offset-2 hover:text-white hover:underline">Closest to campus</Link>
          <Link href="/saved" className="block text-white/90 underline-offset-2 hover:text-white hover:underline">Saved</Link>
        </div>
        <div className="space-y-2 text-sm">
          <p className="font-semibold">Contact {LANDLORD.name}</p>
          <a href={LANDLORD.phoneHref} className="block text-white/90 underline-offset-2 hover:text-white hover:underline">{LANDLORD.phone}</a>
          <a href={`mailto:${LANDLORD.email}`} className="block text-white/90 underline-offset-2 hover:text-white hover:underline">{LANDLORD.email}</a>
        </div>
      </div>
    </footer>
  );
}
