import Link from "next/link";
import { Suspense } from "react";
import Icon from "@/components/Icon";
import Stars from "@/components/Stars";
import SaveButton from "@/components/SaveButton";
import { LANDLORD, availableLabel, fullAddress, usd, type Rental } from "@/lib/rentals";
import { REVIEW_AVERAGE, REVIEW_COUNT } from "@/lib/reviews";
import { PerPersonSummary, SummaryLine } from "@/components/rental/PerPersonSplit";

export function tourHref(r: Rental) {
  const subject = `Tour request: ${fullAddress(r)}, ${r.town}`;
  const body = `Hi Tverdov Housing,\n\nI'd like to see ${fullAddress(r)} (${usd(r.rent)}/mo). We're a group of __ people.\n\nTimes that work for me:\n\nThanks!`;
  return `mailto:${LANDLORD.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export default function ContactCard({ rental: r }: { rental: Rental }) {
  return (
    <div className="rounded-xl border border-line bg-white p-5 shadow-[0_4px_24px_rgb(22_24_29/0.06)]">
      <div className="flex items-start justify-between gap-3">
        <p className="text-2xl font-bold tracking-tight">
          {usd(r.rent)}
          <span className="text-base font-medium text-muted">/mo</span>
        </p>
        <SaveButton id={r.id} variant="outline" />
      </div>
      <Suspense fallback={<SummaryLine rental={r} />}>
        <PerPersonSummary rental={r} />
      </Suspense>
      {availableLabel(r, "long") && <p className="mt-3 text-sm text-body">{availableLabel(r, "long")}</p>}

      <a
        href={tourHref(r)}
        className="mt-5 flex h-12 items-center justify-center gap-2 rounded-lg bg-scarlet font-semibold text-white transition hover:bg-scarlet-dark"
      >
        <Icon name="calendar" className="size-[18px]" /> Request a tour
      </a>

      <div className="mt-5 border-t border-line pt-4">
        <p className="text-xs text-muted">Listed by</p>
        <p className="font-semibold">{LANDLORD.name}</p>
        {REVIEW_COUNT > 0 && (
          <Link href="/#reviews" className="mt-1 inline-flex items-center gap-1.5 text-sm text-body hover:text-ink">
            <Stars rating={Math.round(REVIEW_AVERAGE)} className="size-3.5" />
            <b className="font-semibold text-ink">{REVIEW_AVERAGE.toFixed(1)}</b>
            <span className="underline underline-offset-2">
              {REVIEW_COUNT} reviews mention {LANDLORD.agent}
            </span>
          </Link>
        )}
        <div className="mt-2 flex flex-col gap-1.5 text-sm">
          <a href={LANDLORD.phoneHref} className="inline-flex items-center gap-2 text-body hover:text-ink">
            <Icon name="phone" className="size-4" /> {LANDLORD.phone}
          </a>
          <a href={`mailto:${LANDLORD.email}`} className="inline-flex items-center gap-2 text-body hover:text-ink">
            <Icon name="mail" className="size-4" /> {LANDLORD.email}
          </a>
        </div>
      </div>
    </div>
  );
}
