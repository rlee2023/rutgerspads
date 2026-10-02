"use client";

import Link from "next/link";
import Icon from "./Icon";
import { useSaved } from "@/lib/saved";

export default function SavedNavLink() {
  const { ids } = useSaved();
  return (
    <Link href="/saved" className="inline-flex items-center gap-1.5 text-sm font-medium text-body hover:text-ink">
      <Icon name="heart" className="size-[18px]" filled={ids.length > 0} />
      Saved
      {ids.length > 0 && (
        <span className="rounded-full bg-scarlet px-1.5 py-px text-[11px] font-semibold text-white tabular-nums">{ids.length}</span>
      )}
    </Link>
  );
}
