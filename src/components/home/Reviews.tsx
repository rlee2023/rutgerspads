"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Icon from "@/components/Icon";
import Stars from "@/components/Stars";
import { REVIEWS, REVIEW_AVERAGE, REVIEW_COUNT, REVIEWS_SOURCE_URL, type Review } from "@/lib/reviews";
import { LANDLORD } from "@/lib/rentals";

/** Two rows on wide screens before "Read all". */
const FIRST = 6;

const WIDE = "(min-width: 1024px)";
const MEDIUM = "(min-width: 640px)";

/** How many masonry columns fit: 3 on laptops, 2 on tablets, 1 on phones. */
function useColumns() {
  return useSyncExternalStore(
    (onChange) => {
      const queries = [WIDE, MEDIUM].map((q) => window.matchMedia(q));
      queries.forEach((q) => q.addEventListener("change", onChange));
      return () => queries.forEach((q) => q.removeEventListener("change", onChange));
    },
    () => (window.matchMedia(WIDE).matches ? 3 : window.matchMedia(MEDIUM).matches ? 2 : 1),
    () => 3,
  );
}

function ReviewCard({ review: r }: { review: Review }) {
  const [open, setOpen] = useState(false);
  // Offer "Read more" only when the six-line clamp actually hides something.
  const text = useRef<HTMLQuoteElement>(null);
  const [clamped, setClamped] = useState(false);
  useEffect(() => {
    const el = text.current;
    if (!el) return;
    const measure = () => setClamped(el.scrollHeight > el.clientHeight + 1);
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <figure className="m-0 flex flex-col rounded-2xl bg-white p-5 ring-1 ring-line">
      <Stars rating={r.rating} />
      {/* Verbatim, line breaks and all. */}
      <blockquote ref={text} className={`mt-3 whitespace-pre-line text-[15px] leading-relaxed text-ink ${open ? "" : "line-clamp-6"}`}>
        {r.text}
      </blockquote>
      {(clamped || open) && (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="mt-1.5 self-start text-sm font-semibold underline underline-offset-2 hover:text-scarlet"
        >
          {open ? "Show less" : "Read more"}
        </button>
      )}
      <figcaption className="flex items-center gap-3 pt-4">
        <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-wash text-sm font-semibold text-body">
          {r.author.charAt(0).toUpperCase()}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold">{r.author}</span>
          <span className="block text-xs text-muted">{r.date} · Google review</span>
        </span>
      </figcaption>
    </figure>
  );
}

/** Google reviews that mention Roy, newest first: the first few up front, the rest one tap away. */
export default function Reviews() {
  const [all, setAll] = useState(false);
  const top = useRef<HTMLElement>(null);
  const count = useColumns();
  if (!REVIEWS.length) return null;
  const shown = all ? REVIEWS : REVIEWS.slice(0, FIRST);
  // Dealt across the columns in turn, so newest-first still reads left to right and
  // "Read all" adds reviews below the first ones instead of reshuffling them.
  const columns = Array.from({ length: count }, (_, c) => shown.filter((_, i) => i % count === c));

  const toggle = () => {
    // Collapsing from the bottom of a long list would strand the reader; take them back up.
    if (all) top.current?.scrollIntoView({ block: "start" });
    setAll(!all);
  };

  return (
    <section ref={top} id="reviews" aria-labelledby="reviews-title" className="scroll-mt-24 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="reviews-title" className="text-xl font-bold tracking-tight sm:text-2xl">
            What renters say about {LANDLORD.agent}
          </h2>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-body">
            <Stars rating={Math.round(REVIEW_AVERAGE)} />
            <span>
              <b className="font-semibold text-ink">{REVIEW_AVERAGE.toFixed(1)}</b> from {REVIEW_COUNT} Google reviews that
              mention {LANDLORD.agent} by name
            </span>
          </p>
        </div>
        <a
          href={REVIEWS_SOURCE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold hover:text-scarlet"
        >
          See them on Google <Icon name="external" className="size-4" />
        </a>
      </div>

      <div className="flex items-start gap-4">
        {columns.map((col, c) => (
          <div key={c} className="flex min-w-0 flex-1 flex-col gap-4">
            {col.map((r) => (
              <ReviewCard key={r.id} review={r} />
            ))}
          </div>
        ))}
      </div>

      <div className="flex justify-center">
        <button
          type="button"
          onClick={toggle}
          aria-expanded={all}
          className="rounded-full border border-ink px-6 py-3 text-sm font-semibold transition-colors hover:bg-ink hover:text-white"
        >
          {all ? "Show fewer reviews" : "Show more reviews"}
        </button>
      </div>
    </section>
  );
}
