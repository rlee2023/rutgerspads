# RUEasy

A StreetEasy-style rental search for Tverdov Housing's New Brunswick units: map + list search, per-person pricing, listing pages with full photo galleries and video tours, and saved rentals.

```bash
npm install
npm run dev          # http://localhost:3000
npm run sync         # pull from tvdhousing.com now and see what changed
```

## Listings sync from tvdhousing.com

`data/units.tsv` is the list: RUEasy shows exactly those units and nothing else. Each one is synced from its listing on [tvdhousing.com](https://tvdhousing.com/central-jersey-homes-for-rent/). There's no import step.

**How fresh it stays:**
- While people browse, the site re-reads tvdhousing.com every 15 minutes and re-renders pages every 5.
- Vercel Cron (`vercel.json`) hits `/api/refresh` every 3 hours. The Hobby plan lets each cron job run once a day, so there are eight daily jobs at staggered hours (each may fire up to 59 minutes late). Each run re-syncs from tvdhousing.com right away, so new photos, price changes and takedowns arrive even when nobody visits.
- After a quiet stretch, nothing older than about 12 hours is shown. Listings over 6 hours old are re-checked against tvdhousing.com before rendering, and pages over 6 hours old are re-rendered rather than served (`expireTime`).
- `/api/refresh` is safe to call by hand. It only forces a re-sync if the last one is over an hour old.

- **Posted units take tvdhousing.com's listing**, and the site wins where it disagrees with your table: rent, beds, baths, availability, legal occupancy (from the "legal for N" headline), pets, photos, video tour, description, and security deposit. Application fees and apply links aren't shown, because Rutgers students don't apply or pay a fee. Map coordinates come from the AppFolio portal behind it.
- **Taken down on tvdhousing.com means taken down here.** A unit that has been listed (its `appfolio_id` is recorded, or it was live at the last saved sync) and is no longer posted is removed from RUEasy.
- **Units that have never been listed still show**, with your table's rent, beds, baths, occupancy and pets, and no photos ("coming soon").
- **Heat, cooling, laundry, driveway, street parking and utilities** always come from the table.
- **Luxury units:** put `Yes` in the `luxury` column. Those units get a Luxury badge on cards, listing pages and map previews, and appear under More → Luxury.
- **Listings on tvdhousing.com that aren't in the table are left off.** To add one, add a row.
- **Units that aren't on tvdhousing.com can be listed directly.** Add the row to `units.tsv` (rent, beds, amenities and the luxury column work as usual), then add the building's address to `data/direct.json`. There you set the description, photos (put the files in `public/images/listings/…`), move-in date and 360° tours. Settings that differ per unit go under `units`, keyed by the table's unit name. `{phone}` and `{email}` in a description become RUEasy's contact details. 47 Ray St (Units A–D) is listed this way. If tvdhousing.com ever posts one of these units, that listing takes over and only the tours carry on. Keep the original files in `data/sources/<building>/`; deploys skip that folder.
- **Move-in date.** `data/settings.json` sets `moveIn` (currently June 7, 2027) for every listing, overriding the dates on tvdhousing.com and in direct.json. Delete it to go back to each listing's own date.
- **Map positions** come from AppFolio's pins. Buildings with no AppFolio listing yet (new rows, and direct listings) take theirs from `data/locations.json` (`"address": [lat, lng]`). Without one, a coming-soon unit is left off the map.
- **Rows match listings** by the `appfolio_id` column, which is the `lid` in the tvdhousing.com URL. Rows without an id, or whose listing was re-posted under a new id, match by street, unit number, beds, and rent. Put `-` in `appfolio_id` to keep a row from ever matching.
- **If tvdhousing.com is down**, or its page layout changes so no listings can be read, the site keeps showing the last successful sync. It never reverts to an older copy. Only a build falls back to the saved copy in `src/data/rentals.json`, so a deploy can't fail because tvdhousing.com blinked.
- The `owner` column (DMF/SD) never ships to the site.

`npm run sync` pulls from tvdhousing.com on demand, refreshes that saved copy, and prints what changed: units added or removed, rent changes, units still coming soon, units taken down, tvdhousing.com listings left off because they're not in the table, and places tvdhousing.com overrode your table. It also records each unit's current listing id in `data/units.tsv`, which is how a later sync tells "rented and taken down" apart from "not listed yet".

## Notes

- Per-person rent = monthly rent ÷ legal occupancy.
- "Singles only" (`?singles=1`) splits rent one person per bedroom instead: rent ÷ bedrooms, capped at legal occupancy. Group size then counts bedrooms. The math is in `src/lib/singles.ts`.
- Walk times are straight-line distance × 1.3 at 80 m/min, so they're estimates. Stop positions and the 15/12-minute thresholds live in `src/lib/rentals.ts`.
- Contact details shown on the site (and swapped into synced descriptions in place of the office line) live in `src/data/landlord.json`.
- **The map** is a vector basemap from [OpenFreeMap](https://openfreemap.org): free, no API key, commercial use allowed. It uses the Positron style, with blue water, green parks, and the Rutgers campus tinted. Set `NEXT_PUBLIC_MAP_STYLE_URL` to use another MapLibre style. Devices without WebGL fall back to OpenStreetMap raster tiles.
- **Rutgers bus stops:** the Yard and College Ave Student Center are pinned on every map (positions from OpenStreetMap). Walk times to the nearest stop show only where the walk is realistic (15 min or less). The "Near a bus stop" filter means 12 min or less. Hovering a listing draws its walking line to the stop.
- **New Brunswick photos** in `public/images/nb/` come from Wikimedia Commons. The home page credits each photographer and license, which CC BY and CC BY-SA require. Keep those credits if you swap the photos.
- **The hero** splits the page in two. The headline (Instrument Sans, medium weight) and the search sit on a plain background, and Tverdov's golden-hour flyover of downtown New Brunswick plays in a frame beside them (`src/components/home/HeroFilm.tsx`). The film is muted, slowed to 0.85×, plays only while it's on screen, and has a pause button. Visitors who ask for reduced motion or use Data Saver see the still frame instead. The source is 720p, so it was upscaled with Apple's ML super-resolution. `scripts/hero-video/README.md` has how and how to rebuild it.
- **Google reviews.** The home page and each listing's contact card show the Tverdov Housing Google reviews that mention Roy, the same set as Roy's personal site. They appear newest first. Every review counts toward the rating and total, but the ones listed in `HIDDEN_AUTHORS` in `src/lib/reviews.ts` (currently 2, at Roy's request) aren't displayed. Because they're hidden there, a refresh can't bring them back onto the page. They're real people's words, so they ship verbatim from `src/data/reviews.json` and are never edited by hand.
  - To refresh them, put `SERPAPI_KEY=…` in `.env.local`, run `npm run fetch:reviews`, and commit the updated `src/data/reviews.json`. The script (ported from the personal site) skips if it ran in the last 7 days, spends 1 request to check for changes, and caps itself at 40 requests a month. The cap is low because SerpAPI's free tier (250 a month) is shared with the personal site, which allows itself 200.
  - It doesn't run on Vercel builds. A build there can't save its request count back to the repo, so every deploy would reset the monthly cap.
- Saved rentals live in the visitor's browser (localStorage), not in an account.
