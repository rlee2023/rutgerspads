import Link from "next/link";
import Logo from "./Logo";
import Icon from "./Icon";
import SavedNavLink from "./SavedNavLink";
import { LANDLORD } from "@/lib/rentals";

export default function SiteHeader() {
  return (
    <header className="sticky top-0 z-[1100] border-b border-line bg-white/95 shadow-[inset_0_3px_0_var(--color-scarlet)] backdrop-blur">
      <div className="flex h-16 items-center gap-4 px-4 sm:gap-8 sm:px-6">
        <Logo className="text-[20px] sm:text-[22px]" />
        <nav className="flex items-center gap-4 whitespace-nowrap sm:gap-6">
          <Link href="/rentals" className="text-sm font-medium text-body hover:text-ink">
            Rentals
          </Link>
          <Link href="/group" className="text-sm font-medium text-body hover:text-ink">
            Group match
          </Link>
          <SavedNavLink />
        </nav>
        <a
          href={LANDLORD.phoneHref}
          className="ml-auto hidden items-center gap-2 text-sm font-medium text-body hover:text-ink sm:inline-flex"
        >
          <Icon name="phone" className="size-4" />
          {LANDLORD.phone}
        </a>
      </div>
    </header>
  );
}
