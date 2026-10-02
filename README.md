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
- A Vercel Cron job (`vercel.json`) hits `/api/refresh` every morning at 10:00 UTC (6 AM Eastern), so listings refresh daily even when nobody visits.
- After a quiet stretch, nothing older than about 12 hours is shown. Listings over 6 hours old are re-checked against tvdhousing.com before rendering, and pages over 6 hours old are re-rendered rather than served (`expireTime`).
- `/api/refresh` is safe to call by hand. It only forces a re-sync if the last one is over an hour old.

- **Posted units take tvdhousing.com's listing**, and the site wins where it disagrees with your table: rent, beds, baths, availability, legal occupancy (from the "legal for N" headline), pets, photos, video tour, description, and security deposit. Application fees and apply links aren't shown, because Rutgers students don't apply or pay a fee. Map coordinates come from the AppFolio portal behind it.
- **Taken down on tvdhousing.com means taken down here.** A unit that has been listed (its `appfolio_id` is recorded, or it was live at the last saved sync) and is no longer posted is removed from RUEasy.
- **Units that have never been listed still show**, with your table's rent, beds, baths, occupancy and pets, and no photos ("coming soon").
- **Heat, cooling, laundry, driveway, street parking and utilities** always come from the table.
- **Listings on tvdhousing.com that aren't in the table are left off.** To add one, add a row.
- **Rows match listings** by the `appfolio_id` column, which is the `lid` in the tvdhousing.com URL. Rows without an id, or whose listing was re-posted under a new id, match by street, unit number, beds, and rent. Put `-` in `appfolio_id` to keep a row from ever matching.
- **If tvdhousing.com is down**, or its page layout changes so no listings can be read, the site keeps showing the last successful sync. It never reverts to an older copy. Only a build falls back to the saved copy in `src/data/rentals.json`, so a deploy can't fail because tvdhousing.com blinked.
- The `owner` column (DMF/SD) never ships to the site.

`npm run sync` pulls from tvdhousing.com on demand, refreshes that saved copy, and prints what changed: units added or removed, rent changes, units still coming soon, units taken down, tvdhousing.com listings left off because they're not in the table, and places tvdhousing.com overrode your table. It also records each unit's current listing id in `data/units.tsv`, which is how a later sync tells "rented and taken down" apart from "not listed yet".

## Notes

- Per-person rent = monthly rent ÷ legal occupancy.
- "Singles only" (`?singles=1`) splits rent one person per bedroom instead: rent ÷ bedrooms, capped at legal occupancy. Group size then counts bedrooms. The math is in `src/lib/singles.ts`.
- Walk times are straight-line distance × 1.3 at 80 m/min, so they're estimates.
- Contact details shown on the site (and swapped into synced descriptions in place of the office line) live in `src/data/landlord.json`.
- Map tiles default to OpenStreetMap, which is fine for light traffic. For production, set `NEXT_PUBLIC_MAP_TILE_URL` (and `NEXT_PUBLIC_MAP_TILE_ATTRIBUTION`) to a keyed provider like MapTiler or Stadia.
- Saved rentals live in the visitor's browser (localStorage), not in an account.
