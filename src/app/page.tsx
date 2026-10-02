import Link from "next/link";
import Icon from "@/components/Icon";
import RentalCard from "@/components/RentalCard";
import HeroFinder from "@/components/home/HeroFinder";
import { applyFilters, DEFAULT_FILTERS, type Filters } from "@/lib/filters";
import { LANDLORD, bedsLabel, usd, usualAvailable, type Rental } from "@/lib/rentals";
import { forCards, getRentals } from "@/lib/data";

// Re-render from the synced listings every 5 minutes.
export const revalidate = 300;

const pick = (rentals: Rental[], patch: Partial<Filters>, n = 4) =>
  applyFilters(
    rentals.filter((r) => r.photos.length),
    { ...DEFAULT_FILTERS, ...patch },
  ).slice(0, n);

function Row({ title, href, items, usual }: { title: string; href: string; items: Rental[]; usual: string | null }) {
  return (
    <section className="space-y-4">
      <div className="flex items-end justify-between gap-4">
        <h2 className="text-xl font-bold tracking-tight sm:text-2xl">{title}</h2>
        <Link href={href} className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold hover:text-scarlet">
          See all <Icon name="chevronRight" className="size-4" />
        </Link>
      </div>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((r) => (
          <RentalCard key={r.id} rental={r} usualAvailable={usual} />
        ))}
      </div>
    </section>
  );
}

export default async function Home() {
  const { rentals } = await getRentals();
  const minPP = Math.min(...rentals.map((r) => r.perPerson));
  const moveIn = rentals
    .map((r) => r.available)
    .filter((d): d is string => !!d && d !== "now")
    .sort()[0];
  const moveInLabel = moveIn
    ? new Date(`${moveIn}T12:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" })
    : null;
  const usual = usualAvailable(rentals);
  const count = (patch: Partial<Filters>) => applyFilters(rentals, { ...DEFAULT_FILTERS, ...patch }).length;
  // One-tap starting points: sizes, then the things students ask about first.
  const quick = [
    ...[0, 1, 2, 3, 4, 5].map((b) => ({
      label: b === 5 ? "5+ beds" : bedsLabel(b),
      href: `/rentals?beds=${b}`,
      count: count({ beds: [b] }),
    })),
    { label: "Near a bus stop", href: "/rentals?bus=1&sort=walk_asc", count: count({ bus: true }), divider: true },
    { label: "Under $800/person", href: "/rentals?max=800&sort=pp_asc", count: count({ max: 800 }) },
    { label: "Whole houses", href: "/rentals?house=1", count: count({ house: true }) },
    { label: "Luxury", href: "/rentals?luxury=1", count: count({ luxury: true }) },
  ].filter((q) => q.count > 0);

  return (
    <div>
      <section>
        <div className="mx-auto max-w-[1200px] px-4 pb-8 pt-12 text-center sm:px-6 sm:pt-20">
          <h1 className="text-[40px] font-extrabold leading-[1.05] tracking-[-0.035em] text-ink sm:text-[56px]">
            Rutgers housing, made easy.
          </h1>
          <p className="mx-auto mt-4 max-w-[44rem] text-balance text-lg leading-relaxed text-body">
            Rutgers New Brunswick apartments and houses{moveInLabel ? ` for ${moveInLabel} move\u2011in` : ""}. Up to date
            photos, video tours, rent per person, and the walk estimate to the Rutgers buses.
          </p>
          <HeroFinder rentals={forCards(rentals)} />
        </div>
      </section>

      <nav aria-label="Quick searches" className="border-b border-line">
        <div className="no-scrollbar mx-auto flex max-w-[1200px] items-center gap-2 overflow-x-auto px-4 py-4 sm:px-6 xl:justify-center">
          {quick.map((q) => (
            <span key={q.label} className="flex shrink-0 items-center gap-2">
              {"divider" in q && <span aria-hidden className="mx-1 h-6 w-px bg-line" />}
              <Link
                href={q.href}
                className="rounded-full border border-line bg-white px-4 py-2 text-sm font-semibold transition-colors hover:border-ink hover:bg-wash"
              >
                {q.label === "Near a bus stop" && <Icon name="bus" className="-mt-0.5 mr-1.5 inline size-4 text-scarlet" />}
                {q.label} <span className="font-normal text-muted">{q.count}</span>
              </Link>
            </span>
          ))}
        </div>
      </nav>

      <div className="mx-auto max-w-[1200px] space-y-14 px-4 py-12 sm:px-6">
        <Row
          title={`Best value per person, from ${usd(minPP)}`}
          href="/rentals?sort=pp_asc"
          items={pick(rentals, { sort: "pp_asc" })}
          usual={usual}
        />
        <Row title="Closest to a bus stop" href="/rentals?sort=walk_asc" items={pick(rentals, { sort: "walk_asc" })} usual={usual} />
        <Row title="Whole houses" href="/rentals?house=1" items={pick(rentals, { house: true, sort: "beds_desc" })} usual={usual} />

        <section className="flex flex-col items-start justify-between gap-4 rounded-2xl bg-ink px-6 py-8 text-white sm:flex-row sm:items-center sm:px-10">
          <div>
            <h2 className="text-xl font-bold tracking-tight">Want to see a place in person?</h2>
            <p className="mt-1 text-white/70">Showings are by appointment with {LANDLORD.name}.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <a href={LANDLORD.phoneHref} className="rounded-lg bg-white px-5 py-3 text-sm font-semibold text-ink hover:bg-wash">
              Call {LANDLORD.phone}
            </a>
            <a
              href={`mailto:${LANDLORD.email}`}
              className="rounded-lg border border-white/30 px-5 py-3 text-sm font-semibold hover:bg-white/10"
            >
              Email us
            </a>
          </div>
        </section>
      </div>
    </div>
  );
}
