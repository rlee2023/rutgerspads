"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Icon from "@/components/Icon";

/** One titled part of a sheet: Where, Who, Budget… */
export function SheetSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-b border-line py-6 last:border-b-0">
      <h2 className="mb-3 text-lg font-semibold tracking-tight">{title}</h2>
      {children}
    </section>
  );
}

/**
 * Phones: the search on one full-screen sheet, with what it'll show always in reach at the bottom.
 * Escape closes it, and so does widening the window to `closeFrom` pixels, where the bar takes over.
 */
export default function SearchSheet({
  title,
  onClose,
  closeFrom,
  footer,
  className = "",
  children,
}: {
  title: string;
  onClose: () => void;
  closeFrom: number;
  footer: ReactNode;
  /** Hides the sheet where the bar shows instead (e.g. "lg:hidden"). */
  className?: string;
  children: ReactNode;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const latestClose = useRef(onClose);
  useEffect(() => {
    latestClose.current = onClose;
  });
  useEffect(() => {
    closeRef.current?.focus();
    // The page behind stays put while the sheet scrolls.
    const html = document.documentElement;
    const before = html.style.overflow;
    html.style.overflow = "hidden";
    const close = () => latestClose.current();
    // An Escape that closed a price suggestion list (defaultPrevented) leaves the sheet open.
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && close();
    const wide = window.matchMedia(`(min-width: ${closeFrom}px)`);
    document.addEventListener("keydown", onKey);
    wide.addEventListener("change", close);
    return () => {
      html.style.overflow = before;
      document.removeEventListener("keydown", onKey);
      wide.removeEventListener("change", close);
    };
  }, [closeFrom]);

  // Outside any sticky bar, whose stacking context would keep the sheet under the site header.
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={title} className={`fixed inset-0 z-[1300] flex flex-col bg-white ${className}`}>
      <div className="grid h-14 shrink-0 grid-cols-[2.5rem_1fr_2.5rem] items-center border-b border-line px-3">
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label={`Close ${title.toLowerCase()}`}
          className="grid size-10 place-items-center rounded-full hover:bg-wash"
        >
          <Icon name="close" className="size-5" strokeWidth={2} />
        </button>
        <p className="text-center text-base font-semibold">{title}</p>
      </div>

      <div className="flex-1 overflow-y-auto overscroll-contain px-5">{children}</div>

      <div className="flex shrink-0 items-center justify-between gap-4 border-t border-line bg-white px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
        {footer}
      </div>
    </div>,
    document.body,
  );
}
