import Link from "next/link";
import Form from "next/form";
import Icon from "@/components/Icon";
import RentalCard from "@/components/RentalCard";
import { Photo } from "@/components/Photo";
import { applyFilters, DEFAULT_FILTERS, GROUP_OPTIONS, PRICE_STEPS, type Filters } from "@/lib/filters";
import { LANDLORD, bedsLabel, usd, type Rental } from "@/lib/rentals";
import { getRentals } from "@/lib/data";

// Re-render from the synced listings every 5 minutes.
export const revalidate = 300;

const pick = (rentals: Rental[], patch: Partial<Filters>, n = 4) =>
  applyFilters(
    rentals.filter((r) => r.photos.length),
    { ...DEFAULT_FILTERS, ...patch },
  ).slice(0, n);

function Row({ title, href, items }: { title: string; href: string; items: Rental[] }) {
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
          <RentalCard key={r.id} rental={r} />
        ))}
      </div>
    </section>
  );
}

const selectClass =
  "h-12 w-full rounded-lg border border-line bg-white px-3 text-[15px] font-medium text-ink focus:border-ink focus:outline-none";

export default async function Home() {
  const { rentals } = await getRentals();
  const hero = rentals.find((r) => r.id === "119-central-ave-apt-1") ?? rentals.find((r) => r.photos.length);
  const minPP = Math.min(...rentals.map((r) => r.perPerson));
  const moveIn = rentals
    .map((r) => r.available)
    .filter((d): d is string => !!d && d !== "now")
    .sort()[0];
  const moveInLabel = moveIn
    ? new Date(`${moveIn}T12:00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" })
    : null;
  const availableNow = rentals.some((r) => r.available === "now");
  const timing =
    availableNow && moveInLabel
      ? `, available now or for ${moveInLabel} move-in`
      : moveInLabel
        ? ` for ${moveInLabel} move-in`
        : availableNow
          ? ", available now"
          : "";
  const bedCounts = [0, 1, 2, 3, 4, 5]
    .map((b) => ({ beds: b, count: rentals.filter((r) => (b === 5 ? r.beds >= 5 : r.beds === b)).length }))
    .filter((b) => b.count > 0);

  return (
    <div>
      <section className="relative isolate overflow-hidden">
        {hero?.photos[0] && (
          <div className="absolute inset-0 -z-10">
            <Photo src={hero.photos[0]} alt="" eager />
            <div className="absolute inset-0 bg-gradient-to-r from-black/75 via-black/50 to-black/20" />
          </div>
        )}
        <div className="mx-auto max-w-[1200px] px-4 py-20 sm:px-6 sm:py-28">
          <h1 className="max-w-2xl text-4xl font-extrabold tracking-tight text-white sm:text-6xl">
            Rentals near Rutgers, made easy.
          </h1>
          <p className="mt-4 max-w-xl text-lg text-white/85">
            {rentals.length} New Brunswick apartments and houses{timing}. Real photos, rent per person, and walk times
            to campus.
          </p>

          <Form
            action="/rentals"
            className="mt-8 grid max-w-3xl gap-3 rounded-2xl bg-white p-3 shadow-2xl sm:grid-cols-[1fr_1fr_1fr_auto]"
          >
            <label className="space-y-1">
              <span className="px-1 text-xs font-semibold text-muted">Bedrooms</span>
              <select name="beds" className={selectClass} defaultValue="">
                <option value="">Any</option>
                {[0, 1, 2, 3, 4, 5].map((b) => (
                  <option key={b} value={b}>
                    {b === 5 ? "5+ beds" : bedsLabel(b)}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="px-1 text-xs font-semibold text-muted">Group size</span>
              <select name="group" className={selectClass} defaultValue="">
                <option value="">Any</option>
                {GROUP_OPTIONS.map((g) => (
                  <option key={g} value={g}>
                    {g === 8 ? "8+" : g} people
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="px-1 text-xs font-semibold text-muted">Max per person</span>
              <select name="max" className={selectClass} defaultValue="">
                <option value="">No max</option>
                {PRICE_STEPS.pp.map((p) => (
                  <option key={p} value={p}>
                    {usd(p)}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="submit"
              className="inline-flex h-12 items-center justify-center gap-2 self-end rounded-lg bg-scarlet px-6 font-semibold text-white transition hover:bg-scarlet-dark"
            >
              <Icon name="search" className="size-5" strokeWidth={2} /> Search
            </button>
            <label className="group col-span-full flex cursor-pointer items-center gap-3 border-t border-line px-1 pb-1 pt-3">
              <input type="checkbox" name="singles" value="1" className="peer sr-only" />
              <span className="relative h-5 w-9 shrink-0 rounded-full bg-line transition-colors group-has-[:checked]:bg-scarlet peer-focus-visible:ring-2 peer-focus-visible:ring-scarlet/40">
                <span className="absolute left-0.5 top-0.5 size-4 rounded-full bg-white shadow-sm transition-[left] group-has-[:checked]:left-[18px]" />
              </span>
              <span className="text-sm">
                <span className="font-semibold">Singles only</span>
                <span className="text-muted"> — everyone gets their own bedroom, priced per bedroom</span>
              </span>
            </label>
          </Form>
        </div>
      </section>

      <div className="border-b border-line bg-wash">
        <div className="no-scrollbar mx-auto flex max-w-[1200px] items-center gap-2 overflow-x-auto px-4 py-4 sm:px-6">
          <span className="mr-2 shrink-0 text-sm font-semibold">Browse by size</span>
          {bedCounts.map(({ beds, count }) => (
            <Link
              key={beds}
              href={`/rentals?beds=${beds}`}
              className="shrink-0 rounded-full border border-line bg-white px-4 py-2 text-sm font-semibold hover:border-ink"
            >
              {beds === 5 ? "5+ beds" : bedsLabel(beds)} <span className="font-normal text-muted">{count}</span>
            </Link>
          ))}
          <Link
            href="/rentals?house=1"
            className="shrink-0 rounded-full border border-line bg-white px-4 py-2 text-sm font-semibold hover:border-ink"
          >
            Whole houses{" "}
            <span className="font-normal text-muted">{rentals.filter((r) => r.propertyType === "house").length}</span>
          </Link>
        </div>
      </div>

      <div className="mx-auto max-w-[1200px] space-y-14 px-4 py-12 sm:px-6">
        <Row title={`Best value — from ${usd(minPP)}/person`} href="/rentals?sort=pp_asc" items={pick(rentals, { sort: "pp_asc" })} />
        <Row title="Closest to College Ave" href="/rentals?sort=walk_asc" items={pick(rentals, { sort: "walk_asc" })} />
        <Row title="Whole houses" href="/rentals?house=1" items={pick(rentals, { house: true, sort: "beds_desc" })} />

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
