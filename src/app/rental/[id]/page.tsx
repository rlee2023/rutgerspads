import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Icon, { type IconName } from "@/components/Icon";
import RentalCard from "@/components/RentalCard";
import MapView from "@/components/map/MapView";
import Gallery from "@/components/rental/Gallery";
import Description from "@/components/rental/Description";
import ContactCard, { tourHref } from "@/components/rental/ContactCard";
import PerPersonSplit from "@/components/rental/PerPersonSplit";
import LuxuryBadge from "@/components/LuxuryBadge";
import BackToResults from "@/components/rental/BackToResults";
import { isAllSingles, singlesHeadcount, singlesPerPerson } from "@/lib/singles";
import { getRental, getRentals } from "@/lib/data";
import {
  LANDLORD,
  availableLabel,
  bathsLabel,
  bedsLabel,
  buildingUnits,
  commutePlaces,
  fullAddress,
  isListed,
  kindLabel,
  drivewayLabel,
  petsLabel,
  plural,
  similarRentals,
  streetParkingLabel,
  usd,
  usualAvailable,
  walkableBusStop,
} from "@/lib/rentals";

type Props = { params: Promise<{ id: string }> };

// Re-render from the synced listings every 5 minutes; units posted later render on first visit.
export const revalidate = 300;

export async function generateStaticParams() {
  const { rentals } = await getRentals();
  return rentals.map((r) => ({ id: r.id }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { rental: r } = await getRental((await params).id);
  if (!r) return {};
  return {
    title: `${fullAddress(r)}, ${r.town}`,
    description: `${bedsLabel(r.beds)}, ${bathsLabel(r.baths)} ${kindLabel(r).toLowerCase()} for ${usd(r.rent)}/mo (${usd(r.perPerson)}/person).${r.occupancyListed ? ` Legal for ${r.legalOccupancy}.` : ""}`,
    openGraph: r.photos[0] ? { images: [r.photos[0]] } : undefined,
  };
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-line py-8">
      <h2 className="mb-4 text-lg font-bold tracking-tight">{title}</h2>
      {children}
    </section>
  );
}

function Fact({ icon, value, label }: { icon: IconName; value: string; label: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl bg-wash px-4 py-3">
      <Icon name={icon} className="size-6 shrink-0 text-ink" strokeWidth={1.5} />
      <div className="leading-tight">
        <p className="font-semibold">{value}</p>
        <p className="text-xs text-muted">{label}</p>
      </div>
    </div>
  );
}

export default async function RentalPage({ params }: Props) {
  const { rental: r, rentals } = await getRental((await params).id);
  if (!r) notFound();

  const bus = walkableBusStop(r);
  const siblings = buildingUnits(rentals, r);
  const similar = similarRentals(rentals, r);
  const usual = usualAvailable(rentals);
  const a = r.amenities;
  const commute = commutePlaces(r).map(({ place, walk }) => ({ place, walk }));

  // The few things worth knowing before scrolling — at most four.
  const highlights = (
    [
      // Tours lead: they're the highlight you can act on.
      r.videoId && { icon: "play", text: "Video tour", href: "#video" },
      r.tours.length > 0 && { icon: "orbit", text: "360° tour", href: "#tour" },
      r.furnished && { icon: "sofa", text: "Furnished" },
      a?.cooling && /central/i.test(a.cooling) && { icon: "snow", text: "Central air" },
      a?.hasDriveway && {
        icon: "car",
        text: a.drivewaySpots ? `Driveway for ${plural(a.drivewaySpots, "car")}` : "Driveway parking",
      },
      a?.laundry && { icon: "washer", text: "Laundry" },
      r.pets && (r.pets.cats || r.pets.dogs !== "none") && { icon: "paw", text: petsLabel(r.pets) },
    ].filter(Boolean) as { icon: IconName; text: string; href?: string }[]
  ).slice(0, 4);

  // Units not in units.tsv yet only have what tvdhousing.com publishes.
  const amenities: { icon: IconName; label: string; value: string }[] = [
    ...(a
      ? ([
          { icon: "flame", label: "Heat", value: a.heat ?? "Ask" },
          { icon: "snow", label: "Cooling", value: a.cooling ?? "Ask" },
          { icon: "washer", label: "Laundry", value: a.laundry == null ? "Ask" : a.laundry ? "Yes" : "No" },
          { icon: "car", label: "Driveway", value: drivewayLabel(a) },
          { icon: "car", label: "Street parking", value: streetParkingLabel(a) },
          { icon: "bolt", label: "Utilities", value: a.utilitiesIncluded ? "Included" : "Tenant pays all" },
        ] as const)
      : []),
    { icon: "paw", label: "Pets", value: r.pets ? petsLabel(r.pets) : "Ask" },
    ...(r.furnished ? ([{ icon: "sofa", label: "Furniture", value: "Included" }] as const) : []),
  ];

  const perPersonTerms: [string, string][] = !r.occupancyListed
    ? [["Per person", `${usd(singlesPerPerson(r))} (per bedroom)`]]
    : isAllSingles(r)
      ? [["Per person", `${usd(r.perPerson)} (split ${r.legalOccupancy} ways)`]]
      : [
          ["Per person, shared", `${usd(r.perPerson)} (split ${r.legalOccupancy} ways)`],
          ["Per person, singles", `${usd(singlesPerPerson(r))} (split ${singlesHeadcount(r)} ways)`],
        ];

  const terms: [string, string][] = [
    ["Monthly rent", usd(r.rent)],
    ...perPersonTerms,
    ["Legal occupancy", r.occupancyListed ? `${r.legalOccupancy} people` : "Not listed"],
    ...(r.deposit ? ([["Security deposit", usd(r.deposit)]] as [string, string][]) : []),
    [
      "Availability",
      isListed(r) ? (availableLabel(r, "long")?.replace(/^Available /, "") ?? "Contact for date") : "Coming soon",
    ],
  ];

  return (
    <div className="pb-28 lg:pb-16">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
        <nav className="py-4 text-sm">
          <BackToResults />
        </nav>

        <Gallery photos={r.photos} videoId={r.videoId} tours={r.tours} alt={fullAddress(r)} />

        <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div>
            <p className="flex items-center gap-2 text-sm text-muted">
              {r.luxury && <LuxuryBadge />}
              {kindLabel(r)} in {r.town}
            </p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">{fullAddress(r)}</h1>
            <p className="mt-1 text-body">
              {r.town}, {r.state} {r.zip}
            </p>

            <p className="mt-5 text-3xl font-bold tracking-tight">
              {usd(r.rent)}
              <span className="text-lg font-medium text-muted">/mo</span>
            </p>
            {availableLabel(r, "long") && <p className="mt-1 text-sm text-body">{availableLabel(r, "long")}</p>}

            <PerPersonSplit rental={r} />

            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Fact icon="bed" value={bedsLabel(r.beds)} label="Bedrooms" />
              <Fact icon="bath" value={bathsLabel(r.baths)} label="Bathrooms" />
              <Fact icon="users" value={r.occupancyListed ? `Fits ${r.legalOccupancy}` : "Not listed"} label="Legal occupancy" />
              {bus && <Fact icon="bus" value={`${bus.minutes} min walk`} label={`to ${bus.stop.label} bus stop`} />}
            </div>

            {highlights.length > 0 && (
              <ul className="mt-4 flex flex-wrap gap-2">
                {highlights.map((h) =>
                  h.href ? (
                    // Tours are the one highlight you can act on: it opens the tour in the gallery.
                    <li key={h.text}>
                      <a
                        href={h.href}
                        className="inline-flex items-center gap-1.5 rounded-full bg-scarlet px-3 py-1.5 text-sm font-semibold text-white transition-colors hover:bg-scarlet-dark"
                      >
                        <Icon name={h.icon} className="size-4" filled={h.icon === "play"} strokeWidth={h.icon === "play" ? 0 : 2} />
                        {h.text}
                      </a>
                    </li>
                  ) : (
                    <li
                      key={h.text}
                      className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-sm font-medium text-body"
                    >
                      <Icon name={h.icon} className="size-4 text-ink" />
                      {h.text}
                    </li>
                  ),
                )}
              </ul>
            )}

            <div className="mt-8">
              <Section title="About this rental">
                {r.description ? (
                  <Description text={r.description} />
                ) : (
                  <p className="text-[15px] leading-7 text-body">
                    Listing coming soon — photos and the full description will appear here once it&apos;s posted on
                    tvdhousing.com. Call {LANDLORD.phone} or email {LANDLORD.email} for details or a showing.
                  </p>
                )}
              </Section>

              <Section title="Features & amenities">
                {!a && (
                  <p className="mb-4 text-sm text-body">
                    Heat, cooling, laundry, parking and utilities aren&apos;t listed for this unit yet — call{" "}
                    {LANDLORD.phone} or email {LANDLORD.email} to ask.
                  </p>
                )}
                <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
                  {amenities.map((a) => (
                    <div key={a.label} className="flex items-start gap-3">
                      <Icon name={a.icon} className="mt-0.5 size-5 shrink-0 text-muted" />
                      <div>
                        <dt className="text-xs text-muted">{a.label}</dt>
                        <dd className="font-medium">{a.value}</dd>
                      </div>
                    </div>
                  ))}
                </dl>
              </Section>

              <Section title="Rental terms">
                <dl className="divide-y divide-line rounded-xl border border-line">
                  {terms.map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-4 px-4 py-3 text-sm">
                      <dt className="text-muted">{k}</dt>
                      <dd className="text-right font-semibold">{v}</dd>
                    </div>
                  ))}
                </dl>
              </Section>

              {r.lat != null && (
                <Section title="Getting to campus">
                  <div className="h-[360px] overflow-hidden rounded-xl border border-line">
                    <MapView rentals={[r]} places={commute} activeId={r.id} previews={false} />
                  </div>
                  <ul className="mt-4 divide-y divide-line">
                    {commute.map(({ place, walk }) => (
                      <li key={place.id} className="flex items-center gap-3 py-3">
                        <span
                          className={`grid size-8 shrink-0 place-items-center rounded-full text-white ${
                            place.kind === "bus" ? "bg-scarlet" : "bg-ink"
                          }`}
                        >
                          <Icon name={place.kind === "bus" ? "bus" : place.kind === "train" ? "train" : "school"} className="size-4" />
                        </span>
                        <span className="flex-1 leading-tight">
                          <span className="block font-medium">{place.name}</span>
                          <span className="text-xs text-muted">
                            {place.kind === "bus" ? "Rutgers bus stop" : place.kind === "train" ? "NJ Transit train" : "Rutgers campus"}
                          </span>
                        </span>
                        <span className="text-sm text-body tabular-nums">
                          ~{walk.minutes} min walk · {walk.miles.toFixed(1)} mi
                        </span>
                      </li>
                    ))}
                  </ul>
                  <p className="text-xs text-muted">Walk times are estimates based on distance.</p>
                </Section>
              )}

              {siblings.length > 0 && (
                <Section title={`Also available at ${r.address}`}>
                  <div className="grid gap-5 sm:grid-cols-2">
                    {siblings.map((s) => (
                      <RentalCard key={s.id} rental={s} usualAvailable={usual} />
                    ))}
                  </div>
                </Section>
              )}
            </div>
          </div>

          <aside>
            <div className="lg:sticky lg:top-24">
              <ContactCard rental={r} />
            </div>
          </aside>
        </div>

        {similar.length > 0 && (
          <section className="mt-6 border-t border-line pt-8">
            <h2 className="mb-4 text-lg font-bold tracking-tight">Similar rentals nearby</h2>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {similar.map((s) => (
                <RentalCard key={s.id} rental={s} usualAvailable={usual} />
              ))}
            </div>
          </section>
        )}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-[1050] flex items-center justify-between gap-4 border-t border-line bg-white px-4 py-3 lg:hidden">
        <div className="leading-tight">
          <p className="font-bold">{usd(r.rent)}/mo</p>
          <p className="text-sm font-semibold text-scarlet">{usd(r.perPerson)}/person</p>
        </div>
        <a href={tourHref(r)} className="rounded-lg bg-scarlet px-5 py-3 text-sm font-semibold text-white">
          Request a tour
        </a>
      </div>
    </div>
  );
}
