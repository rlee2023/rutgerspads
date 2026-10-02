import Link from "next/link";

export default function Logo({ className = "text-[22px]" }: { className?: string }) {
  return (
    <Link href="/" aria-label="RUEasy home" className={`font-extrabold tracking-[-0.04em] leading-none ${className}`}>
      <span className="text-scarlet">RU</span>
      <span className="text-ink">Easy</span>
    </Link>
  );
}
