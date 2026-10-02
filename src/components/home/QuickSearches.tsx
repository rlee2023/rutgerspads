import Link from "next/link";
import Icon, { type IconName } from "@/components/Icon";
import { applyFilters, DEFAULT_FILTERS, type Filters } from "@/lib/filters";
import { bedsLabel, usd, type Rental } from "@/lib/rentals";

/**
 * One-tap searches in two rows, after patterns renters already know: a joined bedroom selector
 * (Zillow, StreetEasy) that shows each size's cheapest rent per person, then an icon row of the
 * searches students ask for first (Airbnb's category bar).
 */
export default function QuickSearches({ rentals }: { rentals: Rental[] }) {
  const matching = (patch: Partial<Filters>) => applyFilters(rentals, { ...DEFAULT_FILTERS, ...patch });

  const sizes = [0, 1, 2, 3, 4, 5]
    .map((b) => {
      const list = matching({ beds: [b] });
      return {
        label: b === 5 ? "5+ beds" : bedsLabel(b),
        href: `/rentals?beds=${b}`,
        from: list.length ? Math.min(...list.map((r) => r.perPerson)) : 0,
      };
    })
    .filter((s) => s.from > 0);

  const popular: { label: string; short?: string; icon: IconName; href: string; patch: Partial<Filters> }[] = [
    { label: "Near a bus stop", icon: "bus", href: "/rentals?bus=1&sort=walk_asc", patch: { bus: true } },
    { label: "Under $800/person", short: "Under $800", icon: "tag", href: "/rentals?max=800&sort=pp_asc", patch: { max: 800 } },
    { label: "Whole houses", icon: "home", href: "/rentals?house=1", patch: { house: true } },
    { label: "Luxury", icon: "sparkle", href: "/rentals?luxury=1", patch: { luxury: true } },
  ];
  const shown = popular.filter((p) => matching(p.patch).length > 0);

  return (
    <nav aria-label="Quick searches" className="border-b border-line">
      <div className="mx-auto max-w-[1200px] px-4 py-7 sm:px-6">
        <div
          className="mx-auto grid max-w-2xl divide-x divide-line overflow-hidden rounded-2xl bg-white ring-1 ring-[#d5d8dd]"
          style={{ gridTemplateColumns: `repeat(${sizes.length}, minmax(0, 1fr))` }}
        >
          {sizes.map((s) => (
            <Link
              key={s.href}
              href={s.href}
              className="flex flex-col items-center justify-center px-1 py-2.5 text-center transition-colors hover:bg-wash"
            >
              <span className="whitespace-nowrap text-[15px] font-semibold">{s.label}</span>
              <span className="whitespace-nowrap text-xs text-muted">
                <span className="hidden sm:inline">from </span>
                <b className="font-semibold text-scarlet">{usd(s.from)}</b>
                <span className="hidden sm:inline">/person</span>
              </span>
            </Link>
          ))}
        </div>

        <div className="mt-6 flex justify-center gap-1 sm:gap-12">
          {shown.map((p) => (
            <Link
              key={p.href}
              href={p.href}
              className="group flex w-[5.25rem] flex-col items-center gap-1.5 text-center text-body transition-colors hover:text-ink sm:w-auto"
            >
              <Icon name={p.icon} className="size-6" strokeWidth={1.6} />
              <span className="border-b-2 border-transparent pb-1 text-[13px] font-semibold leading-tight group-hover:border-ink">
                {p.short ? (
                  <>
                    <span className="sm:hidden">{p.short}</span>
                    <span className="hidden sm:inline">{p.label}</span>
                  </>
                ) : (
                  p.label
                )}
              </span>
            </Link>
          ))}
        </div>
      </div>
    </nav>
  );
}
