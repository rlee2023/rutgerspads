"use client";

import Image from "next/image";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Icon from "@/components/Icon";

// Tverdov's golden-hour flyover of downtown New Brunswick (from tvdhousing.com), upscaled from
// 720p with Apple's ML super-resolution and looped seamlessly. See README for how it was made.
const POSTER = "/images/hero/nb-golden-hour.jpg";
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

/** True on the server and for visitors who ask for less motion, so the film only ever starts on the client. */
function useReducedMotion() {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(REDUCED_MOTION);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => true,
  );
}

export default function HeroFilm({ className = "" }: { className?: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const reduced = useReducedMotion();
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  const [showing, setShowing] = useState(false);

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    // Visitors on Data Saver keep the still frame; the film is mood, not content.
    if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    v.defaultPlaybackRate = v.playbackRate = 0.85;
    // Play only while it's on screen, and never over the visitor's own pause.
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !pausedRef.current) v.play().catch(() => undefined);
        else v.pause();
      },
      { threshold: 0.25 },
    );
    io.observe(v);
    return () => io.disconnect();
  }, [reduced]);

  const toggle = () => {
    const v = video.current;
    if (!v) return;
    pausedRef.current = !pausedRef.current;
    setPaused(pausedRef.current);
    if (pausedRef.current) v.pause();
    else v.play().catch(() => undefined);
  };

  return (
    <figure className={`relative m-0 overflow-hidden rounded-3xl bg-ink ${className}`}>
      {/* The still is the first frame of the loop, so the film takes over without a jump. */}
      <Image src={POSTER} alt="" fill priority sizes="(min-width: 1024px) 55vw, 100vw" className="object-cover" />
      {!reduced && (
        <video
          ref={video}
          muted
          loop
          playsInline
          preload="none"
          aria-hidden="true"
          onPlaying={() => setShowing(true)}
          className={`absolute inset-0 size-full object-cover transition-opacity duration-700 ${showing ? "opacity-100" : "opacity-0"}`}
        >
          <source src="/video/nb-golden-hour-1440.mp4" type='video/mp4; codecs="hvc1"' media="(min-width: 1024px)" />
          <source src="/video/nb-golden-hour-1080.mp4" type="video/mp4" media="(min-width: 640px)" />
          <source src="/video/nb-golden-hour-720.mp4" type="video/mp4" />
        </video>
      )}
      <figcaption className="pointer-events-none absolute inset-x-0 bottom-0 bg-linear-to-t from-black/45 to-transparent px-5 pb-4 pt-16 text-[13px] font-medium text-white">
        Downtown New Brunswick at golden hour
      </figcaption>
      {!reduced && (
        <button
          type="button"
          onClick={toggle}
          aria-label={paused ? "Play the New Brunswick video" : "Pause the New Brunswick video"}
          className="absolute bottom-3 right-3 grid size-9 place-items-center rounded-full bg-black/35 text-white backdrop-blur-sm transition-colors hover:bg-black/55"
        >
          <Icon name={paused ? "play" : "pause"} className="size-4" filled={paused} strokeWidth={2.25} />
        </button>
      )}
    </figure>
  );
}
