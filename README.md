# RUEasy

A StreetEasy-style rental search for Tverdov Housing's New Brunswick units, live at [rurenteasy.co](https://rurenteasy.co) (www.rurenteasy.co and rueasy.vercel.app redirect there): map + list search with campus and per-person filters, Group match for groups with different budgets, listing pages with full photo galleries and video tours, and saved rentals.

```bash
npm install
npm run dev          # http://localhost:3000
npm run sync         # pull from tvdhousing.com now and see what changed
npm test             # the sync rules and Group match, against a fake tvdhousing.com
```

## Listings sync from tvdhousing.com

**What shows:**
- **tvdhousing.com decides availability.** A unit shows only while it's posted there. Taken down (rented) means gone; a unit in `data/units.tsv` that isn't posted yet appears on its own once it is.
- **New June 1 listings show on their own.** Any New Brunswick listing with a June 1 move-in (next year's new listings) appears even before it has a table row, with only what tvdhousing.com publishes: no heat, cooling, laundry, parking or utilities until you add a row. A listing posted without a unit number is treated as an apartment.
- **Other listings that aren't in the table are left off.** To add one, add a row.
- **The one exception: direct listings.** Units in `data/direct.json` show without a tvdhousing.com listing. That's 47 Ray St (Units A–D), at Roy's request. Add the row to `units.tsv` (rent, beds, amenities and the luxury column work as usual), then the building's address to `direct.json`, with the description, photos (files in `public/images/listings/…`), move-in date, furnished flag and 360° tours. Per-unit settings go under `units`, keyed by the table's unit name. `{phone}` and `{email}` in a description become RUEasy's contact details. If tvdhousing.com ever posts one of these units, that listing takes over (the tours, furnished flag and move-in date carry on), and a later takedown removes it like any other. Keep the original files in `data/sources/<building>/`; deploys skip that folder.

**Where the details come from:**
- **tvdhousing.com wins** where it disagrees with your table: rent, beds, baths, legal occupancy (from the "legal for N" headline), pets, photos, video tour, description and security deposit. Application fees and apply links aren't shown, because Rutgers students don't apply or pay a fee.
- **The table gives** heat, cooling, laundry, driveway, street parking, utilities, and the **luxury** tag (`Yes` in the `luxury` column: a Luxury badge on cards, listing pages and map previews, and the Luxury shortcut and filter). A row with every amenity column blank shows them as unknown, so a row can exist just to carry a tag.
- **Move-in date.** `data/settings.json` sets `moveIn` (currently June 7, 2027) for every listing, overriding tvdhousing.com. A direct listing with its own `available` keeps it (47 Ray: June 15, 2027). Delete `moveIn` to go back to each listing's own date.
- **Map positions** come from AppFolio's pins, else another listing in the same building, else `data/locations.json` (`"address": [lat, lng]`). A listing AppFolio posted without a street (its pin is just "New Brunswick") gets its street from its description and its building's position.
- **Rows match listings** by the `appfolio_id` column, the `lid` in the tvdhousing.com URL. Rows without an id, or whose listing was re-posted under a new id, match by street, unit number, beds and rent. Put `-` in `appfolio_id` to keep a row from ever matching.
- The `owner` column (DMF/SD) never ships to the site.

**How fresh it stays:**
- Vercel Cron (`vercel.json`) hits `/api/refresh` every hour: 24 daily jobs, since each job can run once a day on the Hobby plan. Each run re-syncs and re-renders the pages, so takedowns, new photos and price changes reach the site within about an hour even when nobody visits. Calling it by hand is safe; it only re-syncs when the last sync is over 15 minutes old.
- While people browse, the listings refresh every 15 minutes and pages re-render every 5. Nothing older than 2 hours is used to render a page.
- A sync is light: the listings page plus AppFolio's map pins. Each listing's detail page (photos, description, legal occupancy, pets) is cached for 2 hours, and renders that need a sync at the same moment share one. tvdhousing.com's host (SiteGround) challenges servers that send bursts of requests, so keep it that way.
- **If tvdhousing.com is down** or its layout changes so no listings can be read, the site keeps the last successful sync. With nothing cached at all, it shows the copy saved at deploy time (`src/data/rentals.json`), so a deploy never fails because tvdhousing.com blinked.

`npm run sync` pulls from tvdhousing.com on demand, refreshes that saved copy, and prints what changed: units added or removed, rent changes, new June 1 listings, direct listings, table units not posted yet, units taken down, other listings left off, and where tvdhousing.com overrode your table. It also records each unit's current listing id in `data/units.tsv`, which is how a later sync tells "rented and taken down" from "not posted yet".

## Notes

- Per-person rent = monthly rent ÷ legal occupancy.
- "Singles only" (`?singles=1`) splits rent one person per bedroom instead: rent ÷ bedrooms, capped at legal occupancy. Group size then counts bedrooms. The math is in `src/lib/singles.ts`.
- Walk times are straight-line distance × 1.3 at 80 m/min, so they're estimates. Stop positions and the 15/12/20-minute thresholds live in `src/lib/rentals.ts`.
- **Campus filter:** a home is near College Ave or Cook/Douglass within a 20-minute walk of that campus's points (The Yard or the College Ave Student Center; the Douglass or Cook student centers). Every listing is near one or the other. Both can be picked.
- **Group match** (`/group`): everyone enters a name and the most they can pay per month. Homes must fit the whole group (legally, or with a bedroom each under Singles only) and come in under the combined budget. Each home shows how to split it: evenly when that's within every budget, otherwise an even split capped at each budget — the lowest budgets pay their max and the rest split what's left evenly. Homes up to 10% over come back as "Just over budget". The group lives in the link (`?p=Name:900&…`), so sharing it shows everyone the same results. The logic is in `src/lib/groupMatch.ts`.
- Contact details shown on the site (and swapped into synced descriptions in place of the office line) live in `src/data/landlord.json`.
- **The map** is a vector basemap from [OpenFreeMap](https://openfreemap.org) (the Liberty style: building footprints and clear streets; free, no API key, commercial use allowed), calmed so the price pins lead: a softer river, neutral hospital and school grounds, and the style's own bus icons hidden. "College Ave" and "Cook/Douglass" labels sit where each campus's stops cluster. Set `NEXT_PUBLIC_MAP_STYLE_URL` to use another MapLibre style. Devices without WebGL fall back to OpenStreetMap raster tiles.
- **Rutgers bus stops:** The Yard and College Ave Student Center (positions from OpenStreetMap), plus College Hall, Red Oak Lane, Lipman Hall, Biel Road, Gibbons and Henderson on Cook/Douglass (names and positions from Rutgers' Passio GO system, checked against OpenStreetMap). The map frames only the stops the shown homes walk to, so narrowing to Cook/Douglass zooms there. Walk times to the nearest stop show only where the walk is realistic (15 min or less); the "Near a bus stop" filter means 12 min or less. Hovering a listing draws its walking line to the stop, and the preview card is placed so it never covers that line, its minutes or the stop.
- **New Brunswick photos** in `public/images/nb/` come from Wikimedia Commons. The home page credits each photographer and license, which CC BY and CC BY-SA require. Keep those credits if you swap the photos.
- **The hero** splits the page in two. The headline (Instrument Sans, medium weight) and the search sit on a plain background, and Tverdov's golden-hour flyover of downtown New Brunswick plays in a frame beside them (`src/components/home/HeroFilm.tsx`). The film is muted, slowed to 0.85×, plays only while it's on screen, and has a pause button. Visitors who ask for reduced motion or use Data Saver see the still frame instead. The source is 720p, so it was upscaled with Apple's ML super-resolution. `scripts/hero-video/README.md` has how and how to rebuild it.
- **Google reviews.** The home page and each listing's contact card show the Tverdov Housing Google reviews that mention Roy, the same set as Roy's personal site. They appear newest first. Every review counts toward the rating and total, but the ones listed in `HIDDEN_AUTHORS` in `src/lib/reviews.ts` (currently 2, at Roy's request) aren't displayed. Because they're hidden there, a refresh can't bring them back onto the page. They're real people's words, so they ship verbatim from `src/data/reviews.json` and are never edited by hand.
  - They come from Roy's personal site, which fetches them from Google every 4 hours. That schedule uses almost all of SerpAPI's free tier, so RUEasy never searches on its own. To bring in the latest, pull the personal site (`~/Roy Website/roy-lee-website-main`), run `npm run fetch:reviews` here (it copies that site's file and lists what's new), then commit `src/data/reviews.json`. Set `REVIEWS_FROM` if the personal site lives somewhere else. If the personal site can't be pulled, run its own `npm run fetch:reviews` first (it uses its own key and SerpAPI's search ledger, usually 1 search), then this one.
- Saved rentals live in the visitor's browser (localStorage), not in an account.
