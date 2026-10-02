// Google reviews of Tverdov Housing that mention Roy, the same set Roy's personal site shows.
//
// `src/data/reviews.json` is written by `npm run fetch:reviews` (scripts/fetch-reviews.mjs) and
// committed, so the site never calls the reviews API at request time. These are real people's
// words used as an endorsement: they ship verbatim and are never paraphrased or tidied. Every one
// counts toward the rating and total; the few Roy chose not to display (HIDDEN_AUTHORS) are only
// left out of the list on the page.
import data from "@/data/reviews.json";

export interface Review {
  id: string;
  /** Reviewer's name exactly as it appears on Google. */
  author: string;
  /** Star rating, 1–5. */
  rating: number;
  /** "September 2026" — month and year, so it never goes stale like "4 days ago". */
  date: string;
  /** The review text, verbatim. */
  text: string;
}

/**
 * Reviews Roy chose not to display on RUEasy (2026-10-02), by author name exactly as Google shows
 * it. They still count in REVIEW_COUNT and REVIEW_AVERAGE. Filtered here rather than deleted from
 * reviews.json, so a refresh can't bring them back onto the page.
 */
const HIDDEN_AUTHORS = new Set(["Daphne Kershenblatt", "Dolphine Matini"]);

const ALL: Review[] = (data as { reviews?: Review[] }).reviews ?? [];

/** The reviews shown on the page, newest first. */
export const REVIEWS: Review[] = ALL.filter((r) => !HIDDEN_AUTHORS.has(r.author));

/** Every review that mentions Roy, shown or not. */
export const REVIEW_COUNT = ALL.length;

/** Average stars across every review, to one decimal. */
export const REVIEW_AVERAGE = REVIEW_COUNT
  ? Math.round((ALL.reduce((sum, r) => sum + r.rating, 0) / REVIEW_COUNT) * 10) / 10
  : 0;

/** The Tverdov Housing listing on Google, opened to its reviews. */
export const REVIEWS_SOURCE_URL =
  "https://www.google.com/search?q=tverdov+housing#lrd=0x89c3c655f903267d:0x8f3125c1df13102c,1,,,,";
