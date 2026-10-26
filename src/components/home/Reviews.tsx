"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Icon from "@/components/Icon";
import Stars from "@/components/Stars";
import { REVIEWS, REVIEW_AVERAGE, REVIEW_COUNT, REVIEWS_SOURCE_URL, type Review } from "@/lib/reviews";
import { LANDLORD } from "@/lib/rentals";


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

/** Soft initial tints, picked by name, so a wall of reviewers doesn't read as one gray block. */
const TINTS = [
  "bg-[#fde8ec] text-[#a8002a]",
  "bg-[#fdf0d9] text-[#8a5a00]",
  "bg-[#e2eefa] text-[#1f5b93]",
  "bg-[#e2f3e8] text-[#1f6b3e]",
  "bg-[#ece6fa] text-[#563c99]",
  "bg-[#e9ecf0] text-[#3b3f47]",
];
const tint = (name: string) => TINTS[[...name].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7) % TINTS.length];

/** Who, then what they said: the order people already read reviews in on Google and Airbnb. */
function ReviewCard({ review: r }: { review: Review }) {
  const [open, setOpen] = useState(false);
  // Offer "Read more" only when the line clamp actually hides something.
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
    <figure className="m-0 flex flex-col">
      <figcaption className="flex items-center gap-3">
        <span aria-hidden className={`grid size-10 shrink-0 place-items-center rounded-full text-[15px] font-semibold ${tint(r.author)}`}>
          {r.author.charAt(0).toUpperCase()}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[15px] font-semibold">{r.author}</span>
          <span className="flex items-center gap-1.5 text-xs text-muted">
            <Stars rating={r.rating} className="size-3" /> {r.date}
          </span>
        </span>
      </figcaption>
      {/* Verbatim, line breaks and all. */}
      <blockquote
        ref={text}
        className={`mt-3 whitespace-pre-line text-[15px] leading-relaxed text-body ${open ? "" : "line-clamp-4"}`}
      >
        {r.text}
      </blockquote>
      {(clamped || open) && (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="mt-1 self-start text-sm font-semibold underline underline-offset-2 hover:text-scarlet"
        >
          {open ? "Show less" : "Read more"}
        </button>
      )}
    </figure>
  );
}

/**
 * Google reviews that mention Roy. Kept deliberately quiet: the rating on the left, two rows of the
 * newest reviews on the right, and the rest one tap away.
 */
export default function Reviews() {
  const [all, setAll] = useState(false);
  const top = useRef<HTMLElement>(null);
  const count = useColumns();
  if (!REVIEWS.length) return null;
  // Two rows up front (three stacked on phones); "Show more" deals the rest in below them.
  const first = count === 1 ? 3 : count * 2;
  const shown = all ? REVIEWS : REVIEWS.slice(0, first);
  // Dealt across the columns in turn, so newest-first still reads left to right and expanding
  // adds reviews below the first row instead of reshuffling it.
  const columns = Array.from({ length: count }, (_, c) => shown.filter((_, i) => i % count === c));

  const toggle = () => {
    // Collapsing from the bottom of a long list would strand the reader; take them back up.
    if (all) top.current?.scrollIntoView({ block: "start" });
    setAll(!all);
  };

  return (
    <section
      ref={top}
      id="reviews"
      aria-labelledby="reviews-title"
      className="grid scroll-mt-24 gap-6 lg:grid-cols-[minmax(0,16rem)_minmax(0,1fr)] lg:gap-12"
    >
      <div>
        <h2 id="reviews-title" className="font-display text-[26px] font-semibold leading-[1.1] tracking-[-0.02em] text-balance sm:text-[32px]">
          What renters say about {LANDLORD.agent}
        </h2>
        <div className="mt-4 flex items-center gap-3">
          <span className="font-display text-6xl font-medium leading-none tracking-[-0.03em]">
            {REVIEW_AVERAGE.toFixed(1)}
          </span>
          <span>
            <Stars rating={Math.round(REVIEW_AVERAGE)} />
            <span className="mt-1 block text-sm leading-snug text-body">
              {REVIEW_COUNT} Google reviews mention {LANDLORD.agent} by name
            </span>
          </span>
        </div>
        <a
          href={REVIEWS_SOURCE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 inline-flex items-center gap-1 text-sm font-semibold hover:text-scarlet"
        >
          See them on Google <Icon name="external" className="size-4" />
        </a>
      </div>

      <div>
        {all ? (
          <div className="flex items-start gap-x-8">
            {columns.map((col, c) => (
              <div key={c} className="flex min-w-0 flex-1 flex-col gap-y-8">
                {col.map((r) => (
                  <ReviewCard key={r.id} review={r} />
                ))}
              </div>
            ))}
          </div>
        ) : (
          // Collapsed, a plain grid keeps the two rows aligned.
          <div className="grid gap-x-8 gap-y-8" style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}>
            {shown.map((r) => (
              <ReviewCard key={r.id} review={r} />
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={toggle}
          aria-expanded={all}
          className="mt-6 inline-flex items-center gap-1 text-sm font-semibold hover:text-scarlet"
        >
          {all ? "Show fewer reviews" : "Show more reviews"}
          <Icon name="chevronDown" className={`size-4 transition-transform ${all ? "rotate-180" : ""}`} />
        </button>
      </div>
    </section>
  );
}
