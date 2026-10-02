import Icon from "./Icon";

/** Five stars, filled up to the rating, in the yellow people know from Google reviews. */
export default function Stars({ rating, className = "size-4" }: { rating: number; className?: string }) {
  return (
    <span className="inline-flex shrink-0 text-[#f5a524]" role="img" aria-label={`${rating} out of 5 stars`}>
      {[0, 1, 2, 3, 4].map((i) => (
        <Icon key={i} name="star" filled strokeWidth={0} className={`${className} ${i < rating ? "" : "text-line"}`} />
      ))}
    </span>
  );
}
