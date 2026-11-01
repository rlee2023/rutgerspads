import Link from "next/link";
import Icon from "./Icon";
import { fullAddress, type Rental } from "@/lib/rentals";

/** A listing's video tour, or its 360° tour when it has no video. */
export function tourOf(r: Rental) {
  if (r.videoId) return { label: "Video tour", hash: "video", icon: "play" as const };
  if (r.tours.length) return { label: "360° tour", hash: "tour", icon: "orbit" as const };
  return null;
}

/**
 * The badge on a listing photo; it opens the listing straight into the tour. Position it with `className`;
 * `href` is the listing's link when it carries a search's group.
 */
export default function TourBadge({ rental: r, href = `/rental/${r.id}`, className = "" }: { rental: Rental; href?: string; className?: string }) {
  const tour = tourOf(r);
  if (!tour) return null;
  const play = tour.icon === "play";
  return (
    <Link
      href={`${href}#${tour.hash}`}
      aria-label={`${tour.label} of ${fullAddress(r)}`}
      className={`absolute inline-flex items-center gap-1.5 rounded-full bg-black/65 py-1 pl-1 pr-2.5 text-[11px] font-bold uppercase tracking-wide text-white shadow-sm backdrop-blur-sm transition-colors hover:bg-black/85 ${className}`}
    >
      <span className="grid size-5 place-items-center rounded-full bg-scarlet">
        <Icon name={tour.icon} className={play ? "ml-px size-2.5" : "size-3"} filled={play} strokeWidth={play ? 0 : 2.25} />
      </span>
      {tour.label}
    </Link>
  );
}
