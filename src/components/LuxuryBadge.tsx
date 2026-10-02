import Icon from "./Icon";

export default function LuxuryBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-ink px-2 py-1 text-[11px] font-bold uppercase tracking-wide text-gold shadow-sm">
      <Icon name="sparkle" className="size-3" filled strokeWidth={1} />
      Luxury
    </span>
  );
}
