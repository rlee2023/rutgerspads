import Image from "next/image";
import Link from "next/link";
import Icon from "@/components/Icon";

// Wikimedia Commons photos, self-hosted at 1600px. Attribution is required for the CC BY ones.
const VIEWS = [
  {
    src: "/images/nb/skyline-sunset.jpg",
    alt: "New Brunswick skyline at sunset, reflected in the Raritan River",
    kicker: "Downtown",
    title: "New Brunswick from the Raritan",
    by: "Forevaclevah",
    page: "https://commons.wikimedia.org/wiki/File:New_Brunswick_NJ_Skyline_at_Sunset.jpg",
    license: "CC BY 3.0",
    licenseUrl: "https://creativecommons.org/licenses/by/3.0/",
  },
  {
    src: "/images/nb/old-queens.jpg",
    alt: "Old Queens, the oldest building at Rutgers",
    kicker: "Rutgers, since 1809",
    title: "Old Queens",
    by: "Zeete",
    page: "https://commons.wikimedia.org/wiki/File:Old_Queens,_New_Brunswick,_NJ_-_looking_north,_2014.jpg",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
  },
  {
    src: "/images/nb/college-ave-hedge.jpg",
    alt: "A hedge spelling out RUTGERS on the College Avenue campus",
    kicker: "Rutgers",
    title: "College Ave campus",
    by: "Tomwsulcer",
    page: "https://commons.wikimedia.org/wiki/File:Rutgers_University_College_Avenue_campus_hedge_spelling_out_Rutgers_in_green.jpg",
    license: "CC0",
    licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
  },
];

export default function NewBrunswick() {
  return (
    <section className="space-y-4">
      <div className="flex items-end justify-between gap-4">
        <h2 className="text-xl font-bold tracking-tight sm:text-2xl">Around New Brunswick</h2>
        <Link href="/rentals" className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold hover:text-scarlet">
          See the map <Icon name="chevronRight" className="size-4" />
        </Link>
      </div>
      {/* The skyline leads; on wide screens the other two stack beside it. */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {VIEWS.map((v, i) => (
          <figure
            key={v.src}
            className={`relative m-0 overflow-hidden rounded-xl bg-wash ${
              i === 0 ? "col-span-2 aspect-[3/2] lg:row-span-2 lg:aspect-auto" : "aspect-[4/3] lg:aspect-[3/2]"
            }`}
          >
            <Image
              src={v.src}
              alt={v.alt}
              fill
              sizes={i === 0 ? "(min-width: 1024px) 800px, 100vw" : "(min-width: 1024px) 400px, 50vw"}
              className="object-cover"
            />
            {/* Caption on a scrim so it reads on any photo. */}
            <figcaption className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/70 via-black/30 to-transparent px-3.5 pb-3 pt-12 text-white">
              <span className="block text-xs font-medium text-white/80">{v.kicker}</span>
              <span className="block truncate text-sm font-semibold sm:text-[15px]">{v.title}</span>
            </figcaption>
          </figure>
        ))}
      </div>
      <p className="text-xs text-muted">
        Photos via Wikimedia Commons:{" "}
        {VIEWS.map((v, i) => (
          <span key={v.src}>
            {i > 0 && ", "}
            <a href={v.page} className="underline underline-offset-2 hover:text-ink">
              {v.by}
            </a>{" "}
            (
            <a href={v.licenseUrl} className="underline underline-offset-2 hover:text-ink">
              {v.license}
            </a>
            )
          </span>
        ))}
        .
      </p>
    </section>
  );
}
