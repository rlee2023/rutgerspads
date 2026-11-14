"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import Icon from "@/components/Icon";

// Keeps the old name (RUEasy), like the saved-rentals key.
export const LAST_SEARCH_KEY = "rueasy:lastSearch";

const noopSubscribe = () => () => {};

function readLastSearch() {
  try {
    return sessionStorage.getItem(LAST_SEARCH_KEY) ?? "/rentals";
  } catch {
    return "/rentals";
  }
}

/** Returns to the search the visitor came from, filters and sort intact. */
export default function BackToResults() {
  const href = useSyncExternalStore(noopSubscribe, readLastSearch, () => "/rentals");
  return (
    <Link href={href} className="inline-flex items-center gap-1 font-medium text-ink hover:underline">
      <Icon name="chevronLeft" className="size-4" strokeWidth={2} />
      Back to results
    </Link>
  );
}
