"use client";

import { useSearchParams } from "next/navigation";
import Icon, { type IconName } from "@/components/Icon";
import { sizeLabel, splitFromParams } from "@/lib/filters";
import { bedsLabel, people, plural, usd, type Rental } from "@/lib/rentals";
import { UNIT_SPLIT, isAllSingles, isSolo, perPerson, singlesHeadcount, singlesPerPerson, splitRent, type Split } from "@/lib/singles";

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

/** The sizes a search's group can be here: its size (and the top of a range), as far as the unit legally fits. */
function groupSizes(r: Rental, s: Split) {
  if (!s.people) return [];
  return [s.people, ...(s.upTo ? [s.upTo] : [])].filter((n) => !r.occupancyListed || n <= r.legalOccupancy);
}

/**
 * Rent per person. Arriving from a search with a group, it's what each of them pays; otherwise two
 * ways: shared to the legal limit, and singles (one person per bedroom).
 */
export function SplitRows({ rental: r, split = UNIT_SPLIT }: { rental: Rental; split?: Split }) {
  const sizes = groupSizes(r, split);
  // Alone, the rent above is already their share.
  if (isSolo(split) && sizes.length < 2) return null;

  if (sizes.length) {
    return (
      <div className="mt-5">
        <p className="mb-2 text-sm font-semibold">Rent per person for your group</p>
        <div className="divide-y divide-line rounded-xl border border-line">
          {sizes.map((n, i) => (
            <Row
              key={n}
              icon="users"
              title={i === 0 ? (n === 1 ? "Just you" : `Split ${n} ways`) : `If you're ${sizeLabel(n)}`}
              note={n === 1 ? "You pay the whole rent" : r.beds >= n ? "A bedroom each" : `${bedsLabel(r.beds)} for ${people(n)}`}
              price={splitRent(r, split, n)}
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="mt-5">
      <p className="mb-2 text-sm font-semibold">Rent per person</p>
      <div className="divide-y divide-line rounded-xl border border-line">
        {!r.occupancyListed ? (
          <Row icon="bed" title="Per bedroom" note="Legal occupancy isn't listed — priced one person per bedroom" price={singlesPerPerson(r)} />
        ) : isAllSingles(r) ? (
          <Row
            icon="bed"
            title="Everyone gets a single"
            note={`${people(r.legalOccupancy)} in ${plural(r.beds, "bedroom")} at full occupancy`}
            price={r.perPerson}
          />
        ) : (
          <>
            <Row icon="users" title="Shared" note={`${people(r.legalOccupancy)}, filled to legal occupancy`} price={r.perPerson} />
            <Row
              icon="bed"
              title="Singles only"
              note={`${people(singlesHeadcount(r))}, everyone gets their own bedroom`}
              price={singlesPerPerson(r)}
            />
          </>
        )}
      </div>
    </div>
  );
}

/** Priced for the group the search carried here (`?group=5`), so the listing matches the card that led to it. */
export default function PerPersonSplit({ rental }: { rental: Rental }) {
  return <SplitRows rental={rental} split={splitFromParams(useSearchParams())} />;
}

/** The contact card's line under the rent: the group's share, or the unit's two splits. */
export function SummaryLine({ rental: r, split = UNIT_SPLIT }: { rental: Rental; split?: Split }) {
  const size = groupSizes(r, split)[0];
  if (isSolo(split)) return null;
  return (
    <p className="mt-0.5 text-sm text-muted">
      {size ? (
        <>
          <b className="text-scarlet">{usd(splitRent(r, split, size))}/person</b> · split {size} ways
        </>
      ) : !r.occupancyListed ? (
        <>
          <b className="text-scarlet">{usd(singlesPerPerson(r))}/person</b> · per bedroom
        </>
      ) : isAllSingles(r) ? (
        <>
          <b className="text-scarlet">{usd(r.perPerson)}/person</b> · all singles
        </>
      ) : (
        <>
          <b className="text-scarlet">{usd(r.perPerson)}</b> shared · <b className="text-scarlet">{usd(singlesPerPerson(r))}</b> singles, per
          person
        </>
      )}
    </p>
  );
}

export function PerPersonSummary({ rental }: { rental: Rental }) {
  return <SummaryLine rental={rental} split={splitFromParams(useSearchParams())} />;
}

/** The phone bar's per-person line, priced the same way. */
export function PerPersonLine({ rental: r }: { rental: Rental }) {
  const split = splitFromParams(useSearchParams());
  const size = groupSizes(r, split)[0];
  if (isSolo(split)) return null;
  return <p className="text-sm font-semibold text-scarlet">{usd(size ? splitRent(r, split, size) : perPerson(r, split.basis))}/person</p>;
}
