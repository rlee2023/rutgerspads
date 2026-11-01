import Icon, { type IconName } from "@/components/Icon";
import HeroFilm from "@/components/home/HeroFilm";
import HeroFinder from "@/components/home/HeroFinder";
import NewBrunswick from "@/components/home/NewBrunswick";
import QuickSearches from "@/components/home/QuickSearches";
import ValueCarousel from "@/components/home/ValueCarousel";
import BusBoard from "@/components/home/BusBoard";
import WholeHouses from "@/components/home/WholeHouses";
import Reviews from "@/components/home/Reviews";
import Stars from "@/components/Stars";
import { applyFilters, DEFAULT_FILTERS, type Filters } from "@/lib/filters";
import { LANDLORD, usualAvailable, type Rental } from "@/lib/rentals";
import { forCards, getRentals } from "@/lib/data";
import { busBoard } from "@/lib/busBoard";
import { REVIEW_AVERAGE, REVIEW_COUNT } from "@/lib/reviews";

// Re-render from the synced listings every 5 minutes.
export const revalidate = 300;

/** What every listing here comes with, listed under the headline. */
const HERO_POINTS: { icon: IconName; label: string }[] = [
  { icon: "camera", label: "Up-to-date photos" },
  { icon: "play", label: "Video tours" },
  { icon: "users", label: "Rent per person" },
  { icon: "walk", label: "Walk estimate to the Rutgers buses" },
];

const pick = (rentals: Rental[], patch: Partial<Filters>, n = 4) =>
  applyFilters(
    rentals.filter((r) => r.photos.length),
    { ...DEFAULT_FILTERS, ...patch },
  ).slice(0, n);

export default async function Home() {
  const { rentals } = await getRentals();
  const moveIn = rentals
    .map((r) => r.available)
    .filter((d): d is string => !!d && d !== "now")
    .sort()[0];
  const moveInLabel = moveIn
    ? new Date(`${moveIn}T12:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" })
    : null;
  const usual = usualAvailable(rentals);
  // Listings without their long descriptions, for anything rendered on the client.
  const cards = forCards(rentals);

  return (
    <div>
      {/* Words on a calm surface, the city beside them: nothing has to be read over the film. */}
      <section className="bg-wash">
        <div className="mx-auto grid max-w-[1440px] gap-8 px-4 py-8 sm:px-6 lg:min-h-[min(760px,calc(100svh-4rem))] lg:grid-cols-2 xl:grid-cols-[minmax(0,46fr)_minmax(0,54fr)] lg:gap-12 lg:py-10">
          <div className="flex flex-col justify-center lg:py-4 lg:pl-4 xl:pl-8">
            <h1 className="font-display text-[44px] font-medium leading-none tracking-[-0.03em] text-ink sm:text-[64px] xl:text-[76px]">
              Rutgers housing,<br className="hidden sm:inline" /> made easy.
            </h1>
            <p className="mt-5 max-w-xl text-balance text-lg text-body sm:text-xl">
              Rutgers New Brunswick apartments and houses{moveInLabel ? ` for ${moveInLabel} move\u2011in` : ""}.
            </p>
            {/* On phones the search comes right after the headline; what every listing includes follows it. */}
            <ul className="order-last mt-8 grid max-w-xl gap-x-8 gap-y-2.5 text-[15px] text-body sm:grid-cols-[max-content_1fr] lg:order-none lg:mt-5">
              {HERO_POINTS.map((p) => (
                <li key={p.label} className="flex items-center gap-2.5">
                  <Icon name={p.icon} className="size-[18px] shrink-0 text-muted" strokeWidth={1.8} />
                  {p.label}
                </li>
              ))}
            </ul>
            <HeroFinder rentals={cards} />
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

      {/* Sections breathe more as the screen widens. */}
      <div className="mx-auto max-w-[1200px] space-y-16 px-4 pt-14 sm:px-6 lg:space-y-24 lg:pt-20">
        <ValueCarousel rentals={pick(cards, { sort: "pp_asc" }, 10)} total={rentals.length} usual={usual} />
        <Reviews />
        <BusBoard stops={busBoard(rentals)} total={applyFilters(rentals, { ...DEFAULT_FILTERS, bus: true }).length} />
        <NewBrunswick />
      </div>

      {/* A gray band gives the big-group section its own room. */}
      <section className="mt-16 bg-wash py-16 lg:mt-24 lg:py-20">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
          <WholeHouses rentals={cards} />
        </div>
      </section>

      <div className="mx-auto max-w-[1200px] px-4 py-16 sm:px-6 lg:py-24">
        {/* White on white after the gray band, held by a hairline; pills like the search button up top. */}
        <section className="flex flex-col items-start justify-between gap-6 rounded-2xl bg-white px-6 py-8 ring-1 ring-line sm:flex-row sm:items-center sm:px-10 sm:py-10">
          <div>
            <h2 className="font-display text-[24px] font-semibold leading-tight tracking-[-0.02em] sm:text-[28px]">Want to see a place in person?</h2>
            <p className="mt-1.5 text-body">Showings are by appointment with {LANDLORD.name}.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <a
              href={LANDLORD.phoneHref}
              className="inline-flex h-12 items-center rounded-full bg-scarlet px-6 text-sm font-semibold text-white transition-colors hover:bg-scarlet-dark"
            >
              Call {LANDLORD.phone}
            </a>
            <a
              href={`mailto:${LANDLORD.email}`}
              className="inline-flex h-12 items-center rounded-full bg-white px-6 text-sm font-semibold ring-1 ring-line transition hover:ring-ink"
            >
              Email us
            </a>
          </div>
        </section>
      </div>
    </div>
  );
}
