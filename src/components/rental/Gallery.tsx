"use client";

import { useCallback, useEffect, useState } from "react";
import Icon from "@/components/Icon";
import { NoPhoto, Photo } from "@/components/Photo";
import { mediumPhoto, type Tour } from "@/lib/rentals";

type View = { kind: "photo"; index: number } | { kind: "video" } | { kind: "tour"; index: number } | null;

export default function Gallery({
  photos,
  videoId,
  tours = [],
  alt,
}: {
  photos: string[];
  videoId: string | null;
  tours?: Tour[];
  alt: string;
}) {
  const [view, setView] = useState<View>(null);
  const count = photos.length;

  const step = useCallback(
    (d: number) => setView((v) => (v?.kind === "photo" ? { kind: "photo", index: (v.index + d + count) % count } : v)),
    [count],
  );

  // Close the viewer, dropping a #video / #tour link's hash so the same link can open it again.
  const close = useCallback(() => {
    setView(null);
    if (location.hash) history.replaceState(null, "", location.pathname + location.search);
  }, []);

  // Cards and the "Video tour" chip link here with #video (or #tour) to open the tour directly.
  useEffect(() => {
    const fromHash = () => {
      if (location.hash === "#video" && videoId) setView({ kind: "video" });
      else if (location.hash === "#tour" && tours.length) setView({ kind: "tour", index: 0 });
    };
    const frame = requestAnimationFrame(fromHash); // after hydration, so server and client markup match
    window.addEventListener("hashchange", fromHash);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("hashchange", fromHash);
    };
  }, [videoId, tours.length]);

  useEffect(() => {
    if (!view) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [view, step, close]);

  // Warm the neighbors so arrowing through full-size photos feels instant.
  const current = view?.kind === "photo" ? view.index : null;
  useEffect(() => {
    if (current == null || count < 2) return;
    for (const i of [current + 1, current - 1]) new Image().src = photos[(i + count) % count];
  }, [current, count, photos]);

  if (!count && !tours.length) {
    return (
      <div className="aspect-[16/7] overflow-hidden rounded-xl">
        <NoPhoto />
      </div>
    );
  }

  const open = (index: number) => setView({ kind: "photo", index });
  const side = photos.slice(1, 5);

  return (
    <>
      <div className="relative">
        {!count ? (
          <div className="aspect-[16/7] overflow-hidden rounded-xl">
            <NoPhoto />
          </div>
        ) : (
        <div
          className={`grid h-[300px] gap-2 overflow-hidden rounded-xl sm:h-[440px] ${
            side.length ? "sm:grid-cols-[3fr_2fr]" : ""
          }`}
        >
          <div className="group/main relative overflow-hidden bg-wash">
            <button type="button" onClick={() => open(0)} className="block size-full overflow-hidden">
              <Photo src={photos[0]} alt={`${alt} — photo 1`} eager className="transition duration-300 hover:scale-[1.02]" />
            </button>
            {/* The tour gets the middle of the main photo, but only on hover (or keyboard focus), so the
                photo itself stays clear. Hidden, it can't be clicked: a click there still opens the photos. */}
            {(videoId || tours.length > 0) && (
              <button
                type="button"
                onClick={() => setView(videoId ? { kind: "video" } : { kind: "tour", index: 0 })}
                className="group pointer-events-none absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-2.5 opacity-0 transition-opacity duration-200 group-hover/main:pointer-events-auto group-hover/main:opacity-100 focus-visible:pointer-events-auto focus-visible:opacity-100"
              >
                <span className="grid size-16 place-items-center rounded-full bg-scarlet text-white shadow-[0_10px_30px_rgb(0_0_0/0.35)] ring-4 ring-white/40 transition-transform group-hover:scale-105 sm:size-[4.5rem]">
                  {videoId ? (
                    <Icon name="play" className="ml-1 size-7" filled strokeWidth={0} />
                  ) : (
                    <Icon name="orbit" className="size-8" strokeWidth={1.9} />
                  )}
                </span>
                <span className="whitespace-nowrap rounded-full bg-black/60 px-3.5 py-1.5 text-sm font-semibold text-white backdrop-blur-sm">
                  {videoId ? "Watch the video tour" : "Take the 360° tour"}
                </span>
              </button>
            )}
          </div>
          {side.length > 0 && (
            <div className={`hidden gap-2 sm:grid ${side.length > 1 ? "grid-cols-2" : ""} ${side.length > 2 ? "grid-rows-2" : ""}`}>
              {side.map((src, i) => (
                <button
                  key={src}
                  type="button"
                  onClick={() => open(i + 1)}
                  className={`overflow-hidden bg-wash ${side.length === 3 && i === 0 ? "row-span-2" : ""}`}
                >
                  <Photo src={mediumPhoto(src)} alt={`${alt} — photo ${i + 2}`} className="transition duration-300 hover:scale-[1.03]" />
                </button>
              ))}
            </div>
          )}
        </div>
        )}
        <div className="absolute bottom-4 right-4 flex gap-2">
          {tours.length > 0 && (
            <button
              type="button"
              onClick={() => setView({ kind: "tour", index: 0 })}
              className="inline-flex items-center gap-2 rounded-lg bg-scarlet px-3.5 py-2 text-sm font-semibold text-white shadow-md hover:bg-scarlet-dark"
            >
              <Icon name="orbit" className="size-4" /> 360° tour
            </button>
          )}
          {videoId && (
            <button
              type="button"
              onClick={() => setView({ kind: "video" })}
              className="inline-flex items-center gap-2 rounded-lg bg-scarlet px-3.5 py-2 text-sm font-semibold text-white shadow-md hover:bg-scarlet-dark"
            >
              <Icon name="play" className="size-4" filled /> Video tour
            </button>
          )}
          {count > 0 && (
            <button
              type="button"
              onClick={() => open(0)}
              className="inline-flex items-center gap-2 rounded-lg bg-white px-3.5 py-2 text-sm font-semibold shadow-md hover:bg-wash"
            >
              <Icon name="grid" className="size-4" /> {count === 1 ? "View photo" : `All ${count} photos`}
            </button>
          )}
        </div>
      </div>

      {view && (
        <div role="dialog" aria-modal="true" aria-label="Photo viewer" className="fixed inset-0 z-[2000] flex flex-col bg-[#0d0e10]">
          <div className="flex items-center justify-between px-4 py-3 text-white sm:px-6">
            <div className="flex gap-1 rounded-lg bg-white/10 p-1 text-sm font-semibold">
              {count > 0 && (
                <button
                  type="button"
                  onClick={() => open(view.kind === "photo" ? view.index : 0)}
                  className={`rounded-md px-3 py-1.5 ${view.kind === "photo" ? "bg-white text-ink" : "text-white/80"}`}
                >
                  Photos ({count})
                </button>
              )}
              {tours.map((t, i) => (
                <button
                  key={t.url}
                  type="button"
                  onClick={() => setView({ kind: "tour", index: i })}
                  className={`rounded-md px-3 py-1.5 ${view.kind === "tour" && view.index === i ? "bg-white text-ink" : "text-white/80"}`}
                >
                  {t.label}
                </button>
              ))}
              {videoId && (
                <button
                  type="button"
                  onClick={() => setView({ kind: "video" })}
                  className={`rounded-md px-3 py-1.5 ${view.kind === "video" ? "bg-white text-ink" : "text-white/80"}`}
                >
                  Video tour
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={close}
              aria-label="Close"
              className="grid size-10 place-items-center rounded-full hover:bg-white/10"
            >
              <Icon name="close" className="size-6" strokeWidth={2} />
            </button>
          </div>

          {view.kind === "photo" ? (
            <>
              <div className="relative flex min-h-0 flex-1 items-center justify-center px-4 sm:px-20">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  key={photos[view.index]}
                  src={photos[view.index]}
                  alt={`${alt} — photo ${view.index + 1}`}
                  className="max-h-full max-w-full rounded-md object-contain"
                />
                {count > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => step(-1)}
                      aria-label="Previous photo"
                      className="absolute left-3 grid size-12 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20 sm:left-6"
                    >
                      <Icon name="chevronLeft" className="size-6" strokeWidth={2} />
                    </button>
                    <button
                      type="button"
                      onClick={() => step(1)}
                      aria-label="Next photo"
                      className="absolute right-3 grid size-12 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20 sm:right-6"
                    >
                      <Icon name="chevronRight" className="size-6" strokeWidth={2} />
                    </button>
                  </>
                )}
              </div>
              <div className="px-4 pb-4 pt-3 sm:px-6">
                <p className="mb-2 text-center text-sm text-white/70 tabular-nums">
                  {view.index + 1} of {count}
                </p>
                <div className="no-scrollbar mx-auto flex max-w-5xl gap-2 overflow-x-auto">
                  {photos.map((src, i) => (
                    <button
                      key={src}
                      type="button"
                      onClick={() => open(i)}
                      className={`h-14 w-20 shrink-0 overflow-hidden rounded-md transition ${
                        i === view.index ? "ring-2 ring-white" : "opacity-50 hover:opacity-100"
                      }`}
                    >
                      <Photo src={mediumPhoto(src)} alt="" />
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : view.kind === "tour" ? (
            <div className="flex min-h-0 flex-1 p-2 sm:p-6">
              <iframe
                key={tours[view.index].url}
                src={tours[view.index].url}
                title={`${alt} — ${tours[view.index].label}`}
                allow="xr-spatial-tracking; gyroscope; accelerometer; fullscreen"
                allowFullScreen
                className="h-full w-full rounded-lg bg-black"
              />
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 items-center justify-center p-4 sm:p-10">
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0`}
                title={`${alt} video tour`}
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
                className="aspect-video w-full max-w-5xl rounded-lg"
              />
            </div>
          )}
        </div>
      )}
    </>
  );
}
