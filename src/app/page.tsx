import Image from "next/image";
import Link from "next/link";
import Icon, { type IconName } from "@/components/Icon";
import RentalCard from "@/components/RentalCard";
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

/** The hero photo: one of our own listings, shot at dusk. Self-hosted so it stays sharp and fast. */
const HERO = {
  src: "/images/hero/286-easton-dusk.jpg",
  alt: "286 Easton Ave at dusk",
  rentalId: "286-easton-ave",
};

/** What every listing here comes with, set as a row under the headline. */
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
  // Credit the photo to its listing while that listing is live.
  const pictured = rentals.find((r) => r.id === HERO.rentalId);

  return (
    <div>
      <section className="relative isolate overflow-hidden text-white">
        <Image src={HERO.src} alt={HERO.alt} fill priority sizes="100vw" className="-z-10 object-cover object-[50%_22%]" />
        {/* The sky and house stay clear up top; it darkens toward the search so the text reads. */}
        <div
          aria-hidden
          className="absolute inset-0 -z-10 bg-[linear-gradient(to_bottom,rgb(0_0_0/0.15)_0%,rgb(0_0_0/0)_24%,rgb(0_0_0/0.3)_55%,rgb(0_0_0/0.78)_100%)]"
        />
        {/* A soft pool of shade right behind the words, so they sit in the photo instead of on it. */}
        <div
          aria-hidden
          className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_48%_34%_at_50%_57%,rgb(0_0_0/0.38),transparent_72%)]"
        />
        <div className="mx-auto flex min-h-[600px] max-w-[1200px] flex-col justify-end px-4 pb-12 pt-32 text-center sm:min-h-[680px] sm:px-6 sm:pb-14">
          <h1 className="text-balance text-[42px] font-extrabold leading-[1.02] tracking-[-0.04em] [text-shadow:0_2px_28px_rgb(0_0_0/0.3)] sm:text-[60px] lg:text-[68px]">
            Rutgers housing, made easy.
          </h1>
          <p className="mx-auto mt-3 w-full max-w-3xl text-balance text-lg font-medium text-white/90 [text-shadow:0_1px_14px_rgb(0_0_0/0.4)] sm:text-xl">
            Rutgers New Brunswick apartments and houses{moveInLabel ? ` for ${moveInLabel} move\u2011in` : ""}.
          </p>
          <ul className="mx-auto mt-4 flex w-full max-w-3xl flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-sm font-medium text-white/85 [text-shadow:0_1px_10px_rgb(0_0_0/0.45)]">
            {HERO_POINTS.map((p) => (
              <li key={p.label} className="inline-flex items-center gap-1.5">
                <Icon name={p.icon} className="size-4 text-white/70" strokeWidth={2} />
                {p.label}
              </li>
            ))}
          </ul>
          <HeroFinder rentals={forCards(rentals)} />
          {REVIEW_COUNT > 0 && (
            <a
              href="#reviews"
              className="group mx-auto mt-2 inline-flex items-center gap-2.5 rounded-full bg-white/12 py-1.5 pl-3 pr-2.5 text-sm text-white ring-1 ring-white/25 backdrop-blur-md transition-colors hover:bg-white/20"
            >
              <Stars rating={Math.round(REVIEW_AVERAGE)} className="size-3.5" />
              <b className="font-semibold">{REVIEW_AVERAGE.toFixed(1)}</b>
              <span aria-hidden className="h-3.5 w-px bg-white/30" />
              <span className="text-white/85 group-hover:text-white">{REVIEW_COUNT} Google reviews</span>
              <Icon name="chevronRight" className="size-3.5 text-white/60" />
            </a>
          )}
        </div>
        {pictured && (
          <Link
            href={`/rental/${pictured.id}`}
            className="absolute bottom-3 right-4 hidden items-center gap-1 text-xs font-medium text-white/75 hover:text-white sm:inline-flex"
          >
            Pictured: {pictured.address} <Icon name="chevronRight" className="size-3.5" />
          </Link>
        )}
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
