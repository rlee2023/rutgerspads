import Link from "next/link";

export default function Logo({ className = "text-[22px]", onDark = false }: { className?: string; onDark?: boolean }) {
  return (
    <Link href="/" aria-label="RUEasy home" className={`font-extrabold tracking-[-0.04em] leading-none ${className}`}>
      <span className="text-scarlet">RU</span>
      <span className={onDark ? "text-white" : "text-ink"}>Easy</span>
    </Link>
  );
}
