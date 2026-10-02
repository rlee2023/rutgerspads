"use client";

import Icon from "./Icon";
import { useSaved } from "@/lib/saved";

export default function SaveButton({ id, variant = "overlay" }: { id: string; variant?: "overlay" | "outline" }) {
  const { isSaved, toggle } = useSaved();
  const saved = isSaved(id);
  const label = saved ? "Remove from saved" : "Save rental";

  if (variant === "outline") {
    return (
      <button
        type="button"
        onClick={() => toggle(id)}
        aria-pressed={saved}
        className="inline-flex items-center gap-2 rounded-lg border border-line px-3.5 py-2 text-sm font-semibold hover:border-ink"
      >
        <Icon name="heart" className={`size-[18px] ${saved ? "text-scarlet" : ""}`} filled={saved} />
        {saved ? "Saved" : "Save"}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => toggle(id)}
      aria-pressed={saved}
      aria-label={label}
      title={label}
      className="relative z-10 grid size-9 place-items-center rounded-full bg-white/90 shadow-sm backdrop-blur transition hover:scale-105 hover:bg-white"
    >
      <Icon name="heart" className={`size-5 ${saved ? "text-scarlet" : "text-ink"}`} filled={saved} strokeWidth={2} />
    </button>
  );
}
