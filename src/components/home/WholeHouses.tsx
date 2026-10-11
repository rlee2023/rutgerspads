import Link from "next/link";
import Icon from "@/components/Icon";
import { Photo } from "@/components/Photo";
import SaveButton from "@/components/SaveButton";
import TourBadge from "@/components/TourBadge";
import { bathsLabel, bedsLabel, mediumPhoto, usd, type Rental } from "@/lib/rentals";

const fits = (r: Rental) => (r.occupancyListed ? `Fits ${r.legalOccupancy}` : bedsLabel(r.beds));

/** Whole houses for big groups: the largest house as the feature, the next two beside it. */
export default function WholeHouses({ rentals }: { rentals: Rental[] }) {
  const houses = rentals.filter((r) => r.propertyType === "house");
  const shown = houses
    .filter((r) => r.photos.length)
    .sort((a, b) => b.legalOccupancy - a.legalOccupancy || b.beds - a.beds || a.perPerson - b.perPerson);
  const [feature, ...rest] = shown;
  if (!feature) return null;
  const side = rest.slice(0, 2);
  const sizes = houses.map((r) => r.legalOccupancy);
  const [least, most] = [Math.min(...sizes), Math.max(...sizes)];

  return (
    <section aria-labelledby="houses-title" className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="houses-title" className="text-xl font-bold tracking-tight sm:text-2xl">
            Whole houses for big groups
          </h2>
          <p className="mt-1 text-sm text-body sm:text-[15px]">
            {houses.length} {houses.length === 1 ? "house" : "houses"} for groups of {least === most ? most : `${least} to ${most}`}, with
            no other tenants in the building.
          </p>
        </div>
        <Link href="/rentals?house=1" className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold hover:text-scarlet">
          See all {houses.length} houses <Icon name="chevronRight" className="size-4" />
        </Link>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-6">
        <article className="group relative aspect-[4/3] overflow-hidden rounded-[18px] bg-ink sm:aspect-[16/10] lg:aspect-auto lg:min-h-[470px]">
          <Photo src={feature.photos[0]} alt={feature.address} className="absolute inset-0 transition duration-500 group-hover:scale-[1.02]" />
          <span className="absolute left-4 top-4 rounded-full bg-white px-3 py-1.5 text-[13px] font-bold">{fits(feature)}</span>
          <div className="absolute right-4 top-4">
            <SaveButton id={feature.id} />
          </div>
          <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/80 via-black/40 to-transparent px-5 pb-5 pt-24 text-white sm:px-6">
            <h3 className="font-display text-[28px] font-semibold leading-tight tracking-[-0.02em] sm:text-[32px]">
              <Link href={`/rental/${feature.id}`} className="after:absolute after:inset-0">
                {feature.address}
              </Link>
            </h3>
            <p className="mt-1 text-[15px] text-white/90">
              {bedsLabel(feature.beds)} · {bathsLabel(feature.baths)} · {fits(feature)}
            </p>
            <p className="mt-2 text-base">
              <b>{usd(feature.rent)}</b>/mo · <b>{usd(feature.perPerson)}</b>/person
            </p>
          </div>
          <TourBadge rental={feature} className="bottom-5 right-5 z-10" />
        </article>

        <div className="grid gap-5 lg:grid-rows-2 lg:gap-6">
          {side.map((r) => (
            <article key={r.id} className="group relative grid grid-cols-[40%_minmax(0,1fr)] overflow-hidden rounded-[18px] bg-white sm:grid-cols-[220px_minmax(0,1fr)]">
              <div className="relative min-h-[170px] bg-wash">
                <Photo src={mediumPhoto(r.photos[0])} alt={r.address} className="absolute inset-0" />
                <TourBadge rental={r} className="bottom-2.5 left-2.5 z-10" />
              </div>
              <div className="flex min-w-0 flex-col justify-center p-4 sm:p-5">
                <span className="self-start rounded-full bg-wash px-2.5 py-1 text-xs font-bold">{fits(r)}</span>
                <h3 className="mt-3 truncate pr-10 text-lg font-semibold">
                  <Link href={`/rental/${r.id}`} className="after:absolute after:inset-0 hover:underline">
                    {r.address}
                  </Link>
                </h3>
                <p className="mt-0.5 text-sm text-body">
                  {bedsLabel(r.beds)} · {bathsLabel(r.baths)}
                </p>
                <p className="mt-2 text-[15px] sm:whitespace-nowrap">
                  <b>{usd(r.rent)}</b>/mo · <b className="text-scarlet">{usd(r.perPerson)}/person</b>
                </p>
              </div>
              <div className="absolute right-3 top-3">
                <SaveButton id={r.id} />
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
