import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-3xl font-bold tracking-tight">This rental isn&apos;t listed</h1>
      <p className="mt-2 text-muted">It may have been leased or removed.</p>
      <Link href="/rentals" className="mt-6 inline-block rounded-lg bg-scarlet px-5 py-2.5 text-sm font-semibold text-white">
        See all rentals
      </Link>
    </div>
  );
}
