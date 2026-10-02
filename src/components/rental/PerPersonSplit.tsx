import Icon, { type IconName } from "@/components/Icon";
import { people, plural, usd, type Rental } from "@/lib/rentals";
import { isAllSingles, singlesHeadcount, singlesPerPerson } from "@/lib/singles";

function Row({ icon, title, note, price }: { icon: IconName; title: string; note: string; price: number }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <Icon name={icon} className="size-5 shrink-0 text-muted" />
      <div className="min-w-0 flex-1 leading-tight">
        <p className="font-semibold">{title}</p>
        <p className="text-xs text-muted">{note}</p>
      </div>
      <p className="shrink-0 text-right font-bold text-scarlet">
        {usd(price)}
        <span className="text-sm font-medium">/person</span>
      </p>
    </div>
  );
}

/** Rent per person two ways: shared to the legal limit, and singles (one person per bedroom). */
export default function PerPersonSplit({ rental: r }: { rental: Rental }) {
  const singles = singlesHeadcount(r);

  return (
    <div className="mt-5">
      <p className="mb-2 text-sm font-semibold">Rent per person</p>
      <div className="divide-y divide-line rounded-xl border border-line">
        {!r.occupancyListed ? (
          <Row
            icon="bed"
            title="Per bedroom"
            note="Legal occupancy isn't listed — priced one person per bedroom"
            price={singlesPerPerson(r)}
          />
        ) : isAllSingles(r) ? (
          <Row
            icon="bed"
            title="Everyone gets a single"
            note={`${people(r.legalOccupancy)} in ${plural(r.beds, "bedroom")} at full occupancy`}
            price={r.perPerson}
          />
        ) : (
          <>
            <Row
              icon="users"
              title="Shared"
              note={`${people(r.legalOccupancy)}, filled to legal occupancy`}
              price={r.perPerson}
            />
            <Row
              icon="bed"
              title="Singles only"
              note={`${people(singles)}, everyone gets their own bedroom`}
              price={singlesPerPerson(r)}
            />
          </>
        )}
      </div>
    </div>
  );
}
