import Link from "next/link";

/** "Rutgers" in scarlet, "Pads" in ink. `onRed` sets it all in white, for the scarlet footer where red would vanish. */
export default function Logo({ className = "text-[22px]", onRed = false }: { className?: string; onRed?: boolean }) {
  return (
    <Link href="/" aria-label="RutgersPads home" className={`whitespace-nowrap font-extrabold tracking-[-0.04em] leading-none ${className}`}>
      <span className={onRed ? "text-white" : "text-scarlet"}>Rutgers</span>
      <span className={onRed ? "text-white" : "text-ink"}>Pads</span>
    </Link>
  );
}
