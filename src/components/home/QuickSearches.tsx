import Link from "next/link";
import Icon, { type IconName } from "@/components/Icon";
import { applyFilters, DEFAULT_FILTERS, type Filters } from "@/lib/filters";
import { usd, type Rental } from "@/lib/rentals";

type Item = { label: string; href: string; from: number | null; icon?: IconName };

const sizeLabel = (b: number) => (b === 0 ? "Studio" : b === 5 ? "5+ bedrooms" : `${b} ${b === 1 ? "bedroom" : "bedrooms"}`);

function Shortcut({ label, href, from, icon }: Item) {
  return (
    <li className="shrink-0 xl:flex-1">
      <Link href={href} className="group flex items-center gap-3 rounded-xl px-4 py-3 transition-colors hover:bg-wash">
        {icon && (
          <Icon name={icon} className="size-5 shrink-0 text-muted transition-colors group-hover:text-scarlet" strokeWidth={1.8} />
        )}
        <span>
          <span className="block whitespace-nowrap text-[15px] font-semibold text-ink transition-colors group-hover:text-scarlet">{label}</span>
          <span className="mt-0.5 block whitespace-nowrap text-[13px] text-muted">From {usd(from!)}/person</span>
        </span>
      </Link>
    </li>
  );
}

/**
 * One-tap starting points under the hero: each bedroom size, then whole houses and luxury.
 * Every shortcut reads the same way — what it is, then the lowest rent per person it leads to.
 */
export default function QuickSearches({ rentals }: { rentals: Rental[] }) {
  const from = (patch: Partial<Filters>) => {
    const list = applyFilters(rentals, { ...DEFAULT_FILTERS, ...patch });
    return list.length ? Math.min(...list.map((r) => r.perPerson)) : null;
  };
  const sizes: Item[] = [0, 1, 2, 3, 4, 5]
    .map((b) => ({ label: sizeLabel(b), href: `/rentals?beds=${b}`, from: from({ beds: [b] }) }))
    .filter((s) => s.from);
  const collections: Item[] = [
    { label: "Whole houses", href: "/rentals?house=1", from: from({ house: true }), icon: "home" as const },
    { label: "Luxury", href: "/rentals?luxury=1", from: from({ luxury: true }), icon: "sparkle" as const },
  ].filter((c) => c.from);

  return (
    <nav aria-label="Browse rentals" className="border-b border-line">
      <div className="mx-auto max-w-[1200px] sm:px-6">
        {/* One row; on smaller screens it scrolls sideways with the next shortcut peeking in. The
            negative margin lines the text up with the page edge, so only the hover fill reaches past it. */}
        <ul className="no-scrollbar flex overflow-x-auto py-3 sm:-mx-4">
          {sizes.map((s) => (
            <Shortcut key={s.href} {...s} />
          ))}
          {collections.length > 0 && <li aria-hidden className="mx-2 my-2.5 w-px shrink-0 bg-line" />}
          {collections.map((c) => (
            <Shortcut key={c.href} {...c} />
          ))}
        </ul>
      </div>
    </nav>
  );
}
