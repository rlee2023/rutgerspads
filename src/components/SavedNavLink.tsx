"use client";

import Link from "next/link";
import Icon from "./Icon";
import { useSaved } from "@/lib/saved";

export default function SavedNavLink() {
  const { ids } = useSaved();
  return (
    // Just the heart on phones, where the header is tight; the label is still read out.
    <Link href="/saved" aria-label={ids.length ? `Saved, ${ids.length}` : "Saved"} className="inline-flex items-center gap-1.5 text-sm font-medium text-body hover:text-ink">
      <Icon name="heart" className="size-[18px]" filled={ids.length > 0} />
      <span className="hidden sm:inline">Saved</span>
      {ids.length > 0 && (
        <span className="rounded-full bg-scarlet px-1.5 py-px text-[11px] font-semibold text-white tabular-nums">{ids.length}</span>
      )}
    </Link>
  );
}
