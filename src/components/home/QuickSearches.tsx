import Link from "next/link";
import Icon, { type IconName } from "@/components/Icon";
import { applyFilters, DEFAULT_FILTERS, type Filters } from "@/lib/filters";
import { bedsLabel, usd, type Rental } from "@/lib/rentals";

/**
 * One-tap searches in a single row: a segmented bedroom control (each size's cheapest rent per
 * person is in its tooltip), then the searches students ask for first as quiet icon links.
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

  const popular: { label: string; icon: IconName; href: string; patch: Partial<Filters> }[] = [
    { label: "Near a bus stop", icon: "bus", href: "/rentals?bus=1&sort=walk_asc", patch: { bus: true } },
    { label: "Under $800/person", icon: "tag", href: "/rentals?max=800&sort=pp_asc", patch: { max: 800 } },
    { label: "Whole houses", icon: "home", href: "/rentals?house=1", patch: { house: true } },
    { label: "Luxury", icon: "sparkle", href: "/rentals?luxury=1", patch: { luxury: true } },
  ];
  const shown = popular.filter((p) => matching(p.patch).length > 0);

  return (
    <nav aria-label="Quick searches" className="border-b border-line">
      <div className="mx-auto flex max-w-[1200px] flex-col items-center gap-x-6 gap-y-2 px-4 py-4 sm:px-6 xl:flex-row xl:justify-center">
        {/* Bedrooms as one segmented control: the hovered size lifts onto a white chip. */}
        <div className="flex max-w-full rounded-full bg-wash p-1">
          {sizes.map((s) => (
            <Link
              key={s.href}
              href={s.href}
              title={`${s.label}, from ${usd(s.from)} per person`}
              className="whitespace-nowrap rounded-full px-2.5 py-2 text-sm font-semibold text-body transition hover:bg-white hover:text-ink hover:shadow-[0_1px_3px_rgb(22_24_29/0.12)] sm:px-4"
            >
              {s.label}
            </Link>
          ))}
        </div>

        <span aria-hidden className="hidden h-6 w-px bg-line xl:block" />

        <div className="no-scrollbar -mx-4 flex max-w-[calc(100%+2rem)] gap-5 overflow-x-auto px-4 sm:mx-0 sm:max-w-full sm:px-0">
          {shown.map((p) => (
            <Link
              key={p.href}
              href={p.href}
              className="group inline-flex shrink-0 items-center gap-2 py-2 text-sm font-medium text-body transition-colors hover:text-ink"
            >
              <Icon name={p.icon} className="size-[18px] text-muted transition-colors group-hover:text-scarlet" strokeWidth={1.8} />
              {p.label}
            </Link>
          ))}
        </div>
      </div>
    </nav>
  );
}
