import Link from "next/link";

/** `onRed` sets the whole wordmark in white, for the scarlet footer where a red "RU" would vanish. */
export default function Logo({ className = "text-[22px]", onRed = false }: { className?: string; onRed?: boolean }) {
  return (
    <Link href="/" aria-label="RUEasy home" className={`font-extrabold tracking-[-0.04em] leading-none ${className}`}>
      <span className={onRed ? "text-white" : "text-scarlet"}>RU</span>
      <span className={onRed ? "text-white" : "text-ink"}>Easy</span>
    </Link>
  );
}
