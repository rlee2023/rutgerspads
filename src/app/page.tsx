import Link from "next/link";
import Icon, { type IconName } from "@/components/Icon";
import RentalCard from "@/components/RentalCard";
import HeroFilm from "@/components/home/HeroFilm";
import HeroFinder from "@/components/home/HeroFinder";
import NewBrunswick from "@/components/home/NewBrunswick";
import QuickSearches from "@/components/home/QuickSearches";
import Reviews from "@/components/home/Reviews";
import Stars from "@/components/Stars";
import { applyFilters, DEFAULT_FILTERS, type Filters } from "@/lib/filters";
import { LANDLORD, usd, usualAvailable, type Rental } from "@/lib/rentals";
import { forCards, getRentals } from "@/lib/data";
import { REVIEW_AVERAGE, REVIEW_COUNT } from "@/lib/reviews";

// Re-render from the synced listings every 5 minutes.
export const revalidate = 300;

/** What every listing here comes with, listed under the headline. */
const HERO_POINTS: { icon: IconName; label: string }[] = [
  { icon: "camera", label: "Up to date photos" },
  { icon: "play", label: "Video tours" },
  { icon: "users", label: "Rent per person" },
  { icon: "walk", label: "Walk estimate to the Rutgers buses" },
];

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

  return (
    <div>
      {/* Words on a calm surface, the city beside them: nothing has to be read over the film. */}
      <section className="bg-wash">
        <div className="mx-auto grid max-w-[1440px] gap-8 px-4 py-8 sm:px-6 lg:min-h-[min(760px,calc(100svh-4rem))] lg:grid-cols-[minmax(0,46fr)_minmax(0,54fr)] lg:gap-12 lg:py-10">
          <div className="flex flex-col justify-center lg:py-4 lg:pl-4 xl:pl-8">
            <h1 className="font-display text-[44px] font-medium leading-none tracking-[-0.03em] text-ink sm:text-[64px] xl:text-[76px]">
              Rutgers housing,<br className="hidden sm:inline" /> made easy.
            </h1>
            <p className="mt-5 max-w-xl text-balance text-lg text-body sm:text-xl">
              Rutgers New Brunswick apartments and houses{moveInLabel ? ` for ${moveInLabel} move\u2011in` : ""}.
            </p>
            <ul className="mt-5 grid max-w-xl gap-x-8 gap-y-2.5 text-[15px] text-body sm:grid-cols-[max-content_1fr]">
              {HERO_POINTS.map((p) => (
                <li key={p.label} className="flex items-center gap-2.5">
                  <Icon name={p.icon} className="size-[18px] shrink-0 text-muted" strokeWidth={1.8} />
                  {p.label}
                </li>
              ))}
            </ul>
            <HeroFinder rentals={forCards(rentals)} />
            {REVIEW_COUNT > 0 && (
              <a
                href="#reviews"
                className="group mt-4 inline-flex w-fit items-center gap-2.5 rounded-full bg-white py-1.5 pl-3 pr-2.5 text-sm ring-1 ring-line transition hover:ring-ink"
              >
                <Stars rating={Math.round(REVIEW_AVERAGE)} className="size-3.5" />
                <b className="font-semibold">{REVIEW_AVERAGE.toFixed(1)}</b>
                <span aria-hidden className="h-3.5 w-px bg-line" />
                <span className="text-body group-hover:text-ink">{REVIEW_COUNT} Google reviews</span>
                <Icon name="chevronRight" className="size-3.5 text-muted" />
              </a>
            )}
          </div>
          <HeroFilm className="aspect-[4/3] sm:aspect-[16/10] lg:aspect-auto" />
        </div>
      </section>

      <QuickSearches rentals={rentals} />

      <div className="mx-auto max-w-[1200px] space-y-14 px-4 py-12 sm:px-6">
        <Row
          title={`Best value per person, from ${usd(minPP)}`}
          href="/rentals?sort=pp_asc"
          items={pick(rentals, { sort: "pp_asc" })}
          usual={usual}
        />
        <Reviews />
        <Row title="Closest to a bus stop" href="/rentals?sort=walk_asc" items={pick(rentals, { sort: "walk_asc" })} usual={usual} />
        <NewBrunswick />
        <Row title="Whole houses" href="/rentals?house=1" items={pick(rentals, { house: true, sort: "beds_desc" })} usual={usual} />

        <section className="flex flex-col items-start justify-between gap-4 rounded-2xl bg-wash px-6 py-8 sm:flex-row sm:items-center sm:px-10">
          <div>
            <h2 className="text-xl font-bold tracking-tight">Want to see a place in person?</h2>
            <p className="mt-1 text-body">Showings are by appointment with {LANDLORD.name}.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <a href={LANDLORD.phoneHref} className="rounded-lg bg-scarlet px-5 py-3 text-sm font-semibold text-white hover:bg-scarlet-dark">
              Call {LANDLORD.phone}
            </a>
            <a
              href={`mailto:${LANDLORD.email}`}
              className="rounded-lg border border-line bg-white px-5 py-3 text-sm font-semibold hover:border-ink"
            >
              Email us
            </a>
          </div>
        </section>
      </div>
    </div>
  );
}
