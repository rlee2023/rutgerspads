"use client";

import { GROUP_SIZES, sizeLabel, tapSize, type GroupSize } from "@/lib/filters";

function hint(size: GroupSize | null) {
  if (!size) return "Not sure yet? Tap two numbers, like 5 and 6.";
  if (size.max === 1) return "Prices show the whole rent.";
  if (size.min === size.max) return `Rent split ${size.max} ways, in places that fit ${sizeLabel(size.max)}. Not sure? Tap a second number.`;
  // Priced for the smaller number, so the price holds even if the last person never joins.
  return `Places that fit ${sizeLabel(size.max)}, priced for ${size.min} — so it works either way.`;
}

/**
 * Who's moving in, as on the home page: a group size (or a range for groups still deciding)
 * and, for groups, whether everyone gets their own bedroom.
 */
export default function WhoPicker({
  size,
  onSize,
  singles,
  onSingles,
  title = "How many people?",
}: {
  size: GroupSize | null;
  onSize: (size: GroupSize | null) => void;
  singles: boolean;
  onSingles: (on: boolean) => void;
  title?: string;
}) {
  // Someone moving in alone has their own bedroom anyway, so the choice only applies to groups.
  const solo = size?.max === 1;
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <p className="text-sm font-semibold">{title}</p>
        {size && (
          <button
            type="button"
            onClick={() => onSize(null)}
            className="text-xs font-semibold text-muted underline-offset-2 hover:text-ink hover:underline"
          >
            Clear
          </button>
        )}
      </div>
      <div className="mt-3 grid grid-cols-4 gap-2">
        {GROUP_SIZES.map((g) => {
          const end = size && (g === size.min || g === size.max);
          const between = size && g > size.min && g < size.max;
          return (
            <button
              key={g}
              type="button"
              aria-pressed={Boolean(end || between)}
              onClick={() => onSize(tapSize(size, g))}
              className={`h-11 rounded-xl border text-sm font-semibold transition-colors ${
                end ? "border-ink bg-ink text-white" : between ? "border-ink bg-wash" : "border-line hover:border-ink"
              }`}
            >
              {sizeLabel(g)}
            </button>
          );
        })}
      </div>
      <p className="mt-2.5 text-[13px] text-muted">{hint(size)}</p>

      {/* "Singles only": the students' own term, the same on the home page and the rentals page. */}
      {!solo && (
        <div className="mt-5 flex items-center justify-between gap-4 border-t border-line pt-4">
          <span>
            <span className="block text-sm font-semibold">Singles only</span>
            <span className="block text-[13px] text-muted">Everyone gets their own bedroom.</span>
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={singles}
            aria-label="Singles only: everyone gets their own bedroom"
            onClick={() => onSingles(!singles)}
            className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${singles ? "bg-scarlet" : "bg-line"}`}
          >
            <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow-sm transition-[left] ${singles ? "left-[22px]" : "left-0.5"}`} />
          </button>
        </div>
      )}
    </div>
  );
}
