"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import Icon, { type IconName } from "@/components/Icon";
import { NoPhoto, Photo } from "@/components/Photo";
import { DEFAULT_FILTERS, FLAGS, applyFilters, parseFilters, serializeFilters, type Filters } from "@/lib/filters";
import {
  DEFAULT_SHARE_RATE,
  OVER_LIMIT,
  SHARE_RATES,
  SPLIT_FROM,
  SPLIT_WALK_MAX,
  TRADEOFFS,
  matchGroup,
  type Member,
  type Placement,
  type Scenario,
  type ShareRate,
  type Split,
  type Tradeoff,
} from "@/lib/groupMatch";
import { CAMPUSES, bathsLabel, bedsLabel, fullAddress, mediumPhoto, people as peopleLabel, plural, usd, type CampusId, type Rental } from "@/lib/rentals";

const EMPTY: Member = { name: "", budget: null, room: "single" };

/** The must-haves a group can hold every home to: the rentals page's own filters. */
type Must = "laundry" | "driveway" | "pets" | "house" | "luxury" | "bus";
const MUSTS: { key: Must; icon: IconName }[] = [
  { key: "laundry", icon: "washer" },
  { key: "driveway", icon: "car" },
  { key: "pets", icon: "paw" },
  { key: "house", icon: "home" },
  { key: "luxury", icon: "sparkle" },
  { key: "bus", icon: "bus" },
];
type Musts = Pick<Filters, Must | "campus">;
const NO_MUSTS: Musts = { campus: [], laundry: false, driveway: false, pets: false, house: false, luxury: false, bus: false };

const TRADEOFF_COPY: Record<Tradeoff, { title: string; detail: string }> = {
  share: { title: "Someone shares a room", detail: "Someone who wanted a single doubles up" },
  add: { title: "Add a roommate", detail: "One or two more people split the rent" },
  over: { title: "Stretch a budget", detail: `Someone pays up to ${OVER_LIMIT * 100}% over their max` },
};

/** The tradeoffs, and for big groups splitting between two homes. */
type Choice = Tradeoff | "split";
const CHOICES: Choice[] = [...TRADEOFFS, "split"];
/** What the group switched on or off itself; the rest follow `allowedByDefault`. */
type Choices = Partial<Record<Choice, boolean>>;
/** Two-home options shown before "Show more". */
const SPLITS_SHOWN = 6;

/** Everything's on for a group. Someone looking alone came for a place of their own, so finding roommates starts off. */
const allowedByDefault = (t: Tradeoff, alone: boolean) => !(t === "add" && alone);

interface State {
  members: Member[];
  rate: ShareRate;
  choices: Choices;
  musts: Musts;
}

/**
 * The group lives in the address (`?p=Roy:800:single&p=Tom:1080:share&rate=half&no=over&yes=add&laundry=1`),
 * so one link shows everyone the same options. Links from before room choices (`?own=1`) still open.
 */
function readUrl(q: URLSearchParams): State {
  const own = q.get("own") === "1";
  const members = q.getAll("p").map((v): Member => {
    const [name = "", budget = "", room] = v.split(":");
    return { name, budget: Number(budget) > 0 ? Number(budget) : null, room: room === "share" || (!room && !own) ? "share" : "single" };
  });
  const f = parseFilters(Object.fromEntries(q));
  const off = (q.get("no") ?? "").split(",");
  const on = (q.get("yes") ?? "").split(",");
  return {
    members: members.length ? members : [EMPTY, EMPTY],
    rate: SHARE_RATES.some((s) => s.id === q.get("rate")) ? (q.get("rate") as ShareRate) : DEFAULT_SHARE_RATE,
    choices: Object.fromEntries(CHOICES.flatMap((t): [Choice, boolean][] => (off.includes(t) ? [[t, false]] : on.includes(t) ? [[t, true]] : []))),
    musts: { campus: f.campus, laundry: f.laundry, driveway: f.driveway, pets: f.pets, house: f.house, luxury: f.luxury, bus: f.bus },
  };
}

function writeUrl({ members, rate, choices, musts }: State) {
  const q = new URLSearchParams(serializeFilters({ ...DEFAULT_FILTERS, ...musts }));
  for (const m of members) if (m.name.trim() || m.budget) q.append("p", `${m.name.trim().replace(/:/g, "")}:${m.budget ?? ""}:${m.room}`);
  if (rate !== DEFAULT_SHARE_RATE) q.set("rate", rate);
  const off = CHOICES.filter((t) => choices[t] === false);
  const on = CHOICES.filter((t) => choices[t] === true);
  if (off.length) q.set("no", off.join(","));
  if (on.length) q.set("yes", on.join(","));
  // Colons and commas are safe in a query; leaving them readable keeps the shared link legible.
  const qs = q.toString().replace(/%3A/gi, ":").replace(/%2C/gi, ",");
  window.history.replaceState(null, "", qs ? `/group?${qs}` : "/group");
}

function Switch({ on, onChange, label }: { on: boolean; onChange: (on: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${on ? "bg-scarlet" : "bg-line"}`}
    >
      <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow-sm transition-[left] ${on ? "left-[22px]" : "left-0.5"}`} />
    </button>
  );
}

function Chip({ on, onClick, icon, children }: { on: boolean; onClick: () => void; icon: IconName; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold transition ${
        on ? "border-scarlet bg-scarlet-tint text-scarlet" : "border-line bg-white hover:border-ink"
      }`}
    >
      <Icon name={on ? "check" : icon} className="size-4" strokeWidth={on ? 2.5 : 1.8} />
      {children}
    </button>
  );
}

/** One person's place in a home: their name, what they'd pay, and anything they'd give up. */
function Seat({ p }: { p: Placement }) {
  const stretched = p.over > 0;
  return (
    <span
      className={`inline-flex items-baseline gap-1.5 rounded-full px-2.5 py-1 text-xs ${
        p.added ? "border border-dashed border-muted/60" : stretched || p.gaveUpSingle ? "bg-[#fff4e5] text-[#8a5a00]" : "bg-wash"
      }`}
    >
      {p.name}
      <b className="font-semibold">{usd(p.share)}</b>
      {stretched && <span>+{usd(p.over)}</span>}
      {!stretched && p.atMax && <span className="text-muted">max</span>}
    </span>
  );
}

/** The bedrooms: who has their own, who shares with whom. */
function Rooms({ s }: { s: Scenario }) {
  const singles = s.people.flatMap((p, i) => (p.room === "single" ? [i] : []));
  // Each shared room once, by position, so two people with the same name still pair up right.
  const pairs = s.people.flatMap((p, i) => (p.partner !== null && i < p.partner ? [[i, p.partner]] : []));
  return (
    <div className="mt-3 space-y-1.5">
      {singles.length > 0 && (
        <p className="flex flex-wrap items-center gap-1.5">
          <Icon name="bed" className="mr-0.5 size-4 shrink-0 text-muted" aria-label="Own bedroom" />
          {singles.map((i) => (
            <Seat key={i} p={s.people[i]} />
          ))}
        </p>
      )}
      {pairs.map(([a, b]) => (
        <p key={a} className="flex flex-wrap items-center gap-1.5">
          <Icon name="users" className="mr-0.5 size-4 shrink-0 text-muted" aria-label="Shared bedroom" />
          <Seat p={s.people[a]} />
          <Seat p={s.people[b]} />
        </p>
      ))}
    </div>
  );
}

const names = (xs: string[]) => (xs.length < 3 ? xs.join(" and ") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

/** What a home (or two) asks of the group, or that it works exactly as asked. */
function Tradeoffs({ homes }: { homes: Scenario[] }) {
  const people = homes.flatMap((h) => h.people);
  const gaveUp = people.filter((p) => p.gaveUpSingle).map((p) => p.name);
  // Two who wanted singles may end up in the same room: "Tom and Jack would share a room".
  const gaveUpRooms = homes.reduce((n, h) => n + new Set(h.people.flatMap((p, i) => (p.gaveUpSingle ? [Math.min(i, p.partner!)] : []))).size, 0);
  const over = people.filter((p) => p.over > 0);
  const added = people.filter((p) => p.added);
  // Name a few; past that, "Everyone $26–$61 over" reads better than eight names.
  const [least, most] = [Math.min(...over.map((p) => p.over)), Math.max(...over.map((p) => p.over))];
  const range = least === most ? usd(least) : `${usd(least)}–${usd(most)}`;
  const overText =
    over.length <= 3
      ? `${over.map((p) => `${p.name} +${usd(p.over)}`).join(", ")} over budget`
      : `${over.length === people.length - added.length ? "Everyone" : `${over.length} of you`} ${range} over budget`;
  return (
    <ul className="mt-2.5 flex flex-wrap gap-1.5 text-xs font-semibold">
      {!gaveUp.length && !over.length && !added.length && (
        <li className="inline-flex items-center gap-1 rounded-full bg-[#e8f4ec] px-2.5 py-1 text-[#1f6b3e]">
          <Icon name="check" className="size-3.5" strokeWidth={2.5} />
          Works as you asked
        </li>
      )}
      {gaveUp.length > 0 && (
        <li className="rounded-full bg-[#fff4e5] px-2.5 py-1 text-[#8a5a00]">
          {names(gaveUp)} would share {gaveUpRooms > 1 ? "rooms" : "a room"}
        </li>
      )}
      {added.length > 0 && (
        <li className="rounded-full border border-ink px-2.5 py-1">
          {/* New roommates share alike, give or take a rounding dollar; the higher is what to recruit for. */}
          +{plural(added.length, "roommate")} at {usd(Math.max(...added.map((p) => p.share)))}
        </li>
      )}
      {over.length > 0 && (
        <li className="rounded-full bg-[#fff4e5] px-2.5 py-1 text-[#8a5a00]">{overText}</li>
      )}
    </ul>
  );
}

function HomeCard({ s }: { s: Scenario }) {
  const r = s.rental;
  return (
    <article className="group relative grid grid-cols-[96px_minmax(0,1fr)] gap-4 rounded-2xl bg-white p-3 ring-1 ring-line transition hover:ring-ink sm:grid-cols-[168px_minmax(0,1fr)]">
      <div className="relative aspect-square overflow-hidden rounded-xl bg-wash sm:aspect-auto sm:h-full sm:min-h-[150px]">
        {r.photos.length ? <Photo src={mediumPhoto(r.photos[0])} alt={fullAddress(r)} className="absolute inset-0" /> : <NoPhoto compact />}
      </div>
      <div className="min-w-0 py-1 pr-1">
        <h3 className="truncate text-[15px] font-semibold sm:text-base">
          {/* A plain link: the listing's own per-person prices assume an even split, which this group isn't using. */}
          <Link href={`/rental/${r.id}`} className="after:absolute after:inset-0 group-hover:underline">
            {fullAddress(r)}
          </Link>
        </h3>
        <p className="mt-0.5 text-[13px] text-muted">
          <b className="text-[15px] font-bold text-ink">{usd(r.rent)}</b>/mo · {bedsLabel(r.beds)} · {bathsLabel(r.baths)} · Fits {r.legalOccupancy}
        </p>

        <Tradeoffs homes={[s]} />
        <Rooms s={s} />

        {(s.saveWithOneMore || s.spareRooms > 0) && (
          <p className="mt-2.5 text-xs text-muted">
            {s.saveWithOneMore
              ? `One more roommate would save each of you about ${usd(s.saveWithOneMore)}/mo.`
              : `${plural(s.spareRooms, "spare bedroom")}.`}
          </p>
        )}
      </div>
    </article>
  );
}

/** A big group across two homes close together: each home with its own people, rooms and shares. */
function SplitCard({ s }: { s: Split }) {
  const [a, b] = s.homes.map((h) => h.rental);
  const title = s.sameBuilding ? `${a.address}, ${a.unit} & ${b.unit}` : `${fullAddress(a)} & ${fullAddress(b)}`;
  return (
    <article className="rounded-2xl bg-white p-4 ring-1 ring-line">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <h3 className="min-w-0 text-[15px] font-semibold sm:text-base">{title}</h3>
        <span className="inline-flex items-center gap-1 text-[13px] text-muted">
          <Icon name={s.sameBuilding ? "building" : "walk"} className="size-4" />
          {s.sameBuilding ? "Same building" : `${s.walk} min walk apart`}
        </span>
      </div>
      <p className="mt-0.5 text-[13px] text-muted">
        <b className="text-[15px] font-bold text-ink">{usd(a.rent + b.rent)}</b>/mo for both · {plural(a.beds + b.beds, "bedroom")}
      </p>
      <Tradeoffs homes={s.homes} />

      <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
        {s.homes.map((h) => {
          const r = h.rental;
          return (
            <div key={r.id} className="group relative rounded-xl p-2.5 ring-1 ring-line transition hover:ring-ink">
              <div className="flex items-center gap-3">
                <div className="relative size-14 shrink-0 overflow-hidden rounded-lg bg-wash">
                  {r.photos.length ? <Photo src={mediumPhoto(r.photos[0])} alt={fullAddress(r)} className="absolute inset-0" /> : <NoPhoto compact />}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">
                    <Link href={`/rental/${r.id}`} className="after:absolute after:inset-0 group-hover:underline">
                      {s.sameBuilding ? r.unit : fullAddress(r)}
                    </Link>
                  </p>
                  <p className="text-xs text-muted">
                    {usd(r.rent)}/mo · {bedsLabel(r.beds)} · {peopleLabel(h.people.length)}
                  </p>
                </div>
              </div>
              <Rooms s={h} />
            </div>
          );
        })}
      </div>
      {s.alike > 0 && <p className="mt-2.5 text-xs text-muted">Other units in this building work out the same.</p>}
    </article>
  );
}

/**
 * Group match: everyone adds the most they can pay and whether they need their own room, and every
 * way the group can make a home work comes back — exactly as asked first, then what would have to
 * give: someone sharing, a roommate or two more, or a budget stretched a little.
 */
export default function GroupMatch({ rentals }: { rentals: Rental[] }) {
  // A shared link opens with the group already filled in; edits keep the address current.
  const params = useSearchParams();
  const [initial] = useState(() => readUrl(new URLSearchParams(params.toString())));
  const [members, setMembers] = useState<Member[]>(initial.members);
  const [rate, setRate] = useState<ShareRate>(initial.rate);
  const [choices, setChoices] = useState<Choices>(initial.choices);
  const [musts, setMusts] = useState<Musts>(initial.musts);
  const [copied, setCopied] = useState(false);
  useEffect(() => writeUrl({ members, rate, choices, musts }), [members, rate, choices, musts]);

  // Only people with a budget count, as in matchGroup.
  const alone = members.filter((m) => m.budget).length === 1;
  const allow = useMemo(() => TRADEOFFS.filter((t) => choices[t] ?? allowedByDefault(t, alone)), [choices, alone]);
  const [allSplits, setAllSplits] = useState(false);

  const homes = useMemo(() => applyFilters(rentals, { ...DEFAULT_FILTERS, ...musts }), [rentals, musts]);
  const plan = useMemo(() => matchGroup(homes, members, { shareRate: rate, allow }), [homes, members, rate, allow]);
  const n = plan.people.length;
  const asAsked = plan.scenarios.filter((s) => !s.tradeoffs.length).length;
  const singles = plan.people.filter((p) => p.room === "single").length;
  const mustCount = musts.campus.length + MUSTS.filter((m) => musts[m.key]).length;
  // Big groups can also split between two homes close together.
  const big = n >= SPLIT_FROM;
  const splitOn = choices.split ?? true;
  const showSplits = big && splitOn && plan.splits.length > 0;
  const tooBig = n > plan.largest && plan.largest > 0;

  const update = (i: number, patch: Partial<Member>) => setMembers((ms) => ms.map((m, j) => (j === i ? { ...m, ...patch } : m)));
  const toggleCampus = (id: CampusId) =>
    setMusts((m) => ({ ...m, campus: m.campus.includes(id) ? m.campus.filter((c) => c !== id) : [...m.campus, id] }));
  const share = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked; the address bar has the same link.
    }
  };

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-10 sm:px-6 lg:py-14">
      <div className="max-w-2xl">
        <h1 className="font-display text-[34px] font-semibold leading-[1.05] tracking-[-0.02em] sm:text-[44px]">Match your group</h1>
        <p className="mt-3 text-[17px] text-body">
          Add everyone, the most each of you can pay, and who needs their own room. You&apos;ll see every way your group can make a home
          work: who sleeps where, what each of you pays, and what would have to give.
        </p>
      </div>

      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] lg:gap-12">
        {/* The group */}
        <section aria-label="Your group" className="rounded-2xl bg-white p-5 ring-1 ring-line lg:sticky lg:top-24">
          <div className="grid grid-cols-[minmax(0,1fr)_88px_84px_28px] gap-2 px-1 text-xs font-semibold text-muted">
            <span>Name</span>
            <span>Max/mo</span>
            <span>Room</span>
          </div>
          <ul className="mt-2 space-y-2">
            {members.map((m, i) => {
              const who = m.name.trim() || `Person ${i + 1}`;
              return (
                <li key={i} className="grid grid-cols-[minmax(0,1fr)_88px_84px_28px] items-center gap-2">
                  <input
                    value={m.name}
                    onChange={(e) => update(i, { name: e.target.value })}
                    placeholder={`Person ${i + 1}`}
                    aria-label={`Person ${i + 1} name`}
                    autoComplete="off"
                    className="h-11 min-w-0 rounded-xl border border-line px-3 text-[15px] outline-none transition-colors placeholder:text-muted focus:border-ink"
                  />
                  <label className="flex h-11 min-w-0 items-center gap-0.5 rounded-xl border border-line px-2.5 text-[15px] transition-colors focus-within:border-ink">
                    <span className={m.budget ? "text-ink" : "text-muted"}>$</span>
                    <input
                      value={m.budget ?? ""}
                      onChange={(e) => {
                        const v = Number(e.target.value.replace(/\D/g, "").slice(0, 5));
                        update(i, { budget: v > 0 ? v : null });
                      }}
                      inputMode="numeric"
                      placeholder="900"
                      aria-label={`${who}'s budget per month`}
                      className="w-full min-w-0 bg-transparent tabular-nums outline-none placeholder:text-muted"
                    />
                  </label>
                  {/* One tap flips it: their own bedroom, or happy to share one. */}
                  <button
                    type="button"
                    onClick={() => update(i, { room: m.room === "single" ? "share" : "single" })}
                    aria-label={`${who}: ${m.room === "single" ? "needs their own room" : "happy to share a room"}. Switch.`}
                    className={`inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border text-sm font-semibold transition-colors ${
                      m.room === "single" ? "border-ink bg-ink text-white" : "border-line hover:border-ink"
                    }`}
                  >
                    <Icon name={m.room === "single" ? "bed" : "users"} className="size-4" />
                    {m.room === "single" ? "Single" : "Share"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMembers((ms) => (ms.length > 1 ? ms.filter((_, j) => j !== i) : [EMPTY]))}
                    aria-label={`Remove ${who}`}
                    className="grid size-7 place-items-center rounded-full text-muted transition-colors hover:bg-wash hover:text-ink"
                  >
                    <Icon name="close" className="size-4" strokeWidth={2} />
                  </button>
                </li>
              );
            })}
          </ul>
          <button
            type="button"
            onClick={() => setMembers((ms) => [...ms, EMPTY])}
            className="mt-3 inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold transition-colors hover:bg-wash"
          >
            <Icon name="plus" className="size-4" strokeWidth={2.25} />
            Add person
          </button>

          <div className="mt-4 border-t border-line pt-4">
            <p className="text-sm font-semibold">Someone sharing a room pays</p>
            <div className="mt-2 grid grid-cols-3 rounded-lg bg-wash p-1 text-sm font-semibold">
              {SHARE_RATES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={rate === s.id}
                  onClick={() => setRate(s.id)}
                  className={`rounded-md py-1.5 ${rate === s.id ? "bg-white shadow-sm" : "text-muted"}`}
                >
                  {s.label}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-[13px] text-muted">
              {rate === "same" ? "Everyone pays the same share." : rate === "half" ? "Each bedroom costs the same; two sharing split theirs." : "than someone with their own room."}
            </p>
          </div>

          {n > 0 && (
            <div className="mt-4 rounded-xl bg-wash px-4 py-3 text-sm">
              <p>
                <b>{peopleLabel(n)}</b> · <b>{usd(plan.total)}</b>/mo together
              </p>
              <p className="mt-0.5 text-muted">
                {singles === n ? "Everyone wants a single." : singles ? `${singles} want${singles === 1 ? "s" : ""} a single, ${n - singles} will share.` : "Everyone's happy to share."}
              </p>
            </div>
          )}
          {n > 0 && (
            <button type="button" onClick={share} className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold hover:text-scarlet">
              <Icon name={copied ? "check" : "link"} className="size-4" strokeWidth={2} />
              {copied ? "Link copied" : "Copy link for your group"}
            </button>
          )}
        </section>

        {/* What's possible */}
        <section aria-live="polite" aria-label="Homes for your group" className="min-w-0">
          {n === 0 ? (
            <div className="rounded-2xl bg-wash px-6 py-12 text-center">
              <Icon name="users" className="mx-auto size-8 text-muted" strokeWidth={1.6} />
              <p className="mt-3 font-semibold">Add a budget to start</p>
              <p className="mt-1 text-sm text-muted">Options show up here as you type.</p>
            </div>
          ) : (
            <>
              <h2 className="text-lg font-semibold">What&apos;s possible</h2>
              <div className="mt-3 divide-y divide-line rounded-2xl bg-white ring-1 ring-line">
                <p className="flex items-center gap-3 px-4 py-3.5">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-[#e8f4ec] text-[#1f6b3e]">
                    <Icon name="check" className="size-3.5" strokeWidth={2.75} />
                  </span>
                  <span className="flex-1 text-sm">
                    <b>{plural(asAsked, "home")}</b> {asAsked === 1 ? "works" : "work"} just as you asked
                  </span>
                </p>
                {TRADEOFFS.map((t) => {
                  const on = allow.includes(t);
                  const count = plan.needs[t];
                  return (
                    <div key={t} className="flex items-center gap-3 px-4 py-3">
                      <Switch on={on} onChange={(v) => setChoices((c) => ({ ...c, [t]: v }))} label={TRADEOFF_COPY[t].title} />
                      <span className="min-w-0 flex-1 leading-tight">
                        <span className="block text-sm font-semibold">{TRADEOFF_COPY[t].title}</span>
                        <span className="block text-[13px] text-muted">
                          {t === "add" && alone ? "Find one or two people to split the rent with" : TRADEOFF_COPY[t].detail}
                        </span>
                      </span>
                      <span className={`shrink-0 text-right text-[13px] tabular-nums ${on && count ? "font-semibold text-ink" : "text-muted"}`}>
                        {on ? plural(count, "home") : count ? `+${plural(count, "home")}` : "—"}
                      </span>
                    </div>
                  );
                })}
                {big && (
                  <div className="flex items-center gap-3 px-4 py-3">
                    <Switch on={splitOn} onChange={(v) => setChoices((c) => ({ ...c, split: v }))} label="Split between two homes" />
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block text-sm font-semibold">Split between two homes</span>
                      <span className="block text-[13px] text-muted">Same building, or within a {SPLIT_WALK_MAX}-minute walk</span>
                    </span>
                    <span className={`shrink-0 text-right text-[13px] tabular-nums ${splitOn && plan.splits.length ? "font-semibold text-ink" : "text-muted"}`}>
                      {splitOn ? plural(plan.splits.length, "pair") : plan.splits.length ? `+${plural(plan.splits.length, "pair")}` : "—"}
                    </span>
                  </div>
                )}
              </div>

              <div className="mt-6">
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="text-sm font-semibold">Must haves</h3>
                  {mustCount > 0 && (
                    <button type="button" onClick={() => setMusts(NO_MUSTS)} className="text-xs font-semibold text-muted underline-offset-2 hover:text-ink hover:underline">
                      Clear
                    </button>
                  )}
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {CAMPUSES.map((c) => (
                    <Chip key={c.id} on={musts.campus.includes(c.id)} onClick={() => toggleCampus(c.id)} icon="school">
                      Near {c.label}
                    </Chip>
                  ))}
                  {MUSTS.map((m) => (
                    <Chip key={m.key} on={musts[m.key]} onClick={() => setMusts((x) => ({ ...x, [m.key]: !x[m.key] }))} icon={m.icon}>
                      {FLAGS[m.key].label.replace(/ \(.*\)$/, "")}
                    </Chip>
                  ))}
                </div>
              </div>

              <h2 className="mt-8 text-lg font-semibold">
                {plan.scenarios.length
                  ? `${plural(plan.scenarios.length, "home")} could work for your group`
                  : tooBig
                    ? `No home here fits ${n} people`
                    : showSplits
                      ? "No single home works yet"
                      : "Nothing works yet"}
              </h2>
              <p className="mt-1 text-sm text-muted">
                {plan.scenarios.length
                  ? asAsked && asAsked < plan.scenarios.length
                    ? "Exact fits first, then the ones that ask the least of you."
                    : "Closest to what you asked first."
                  : showSplits
                    ? `${tooBig ? `The biggest fit ${plan.largest}, but` : "But"} two homes close together can.`
                    : tooBig
                      ? big && !splitOn && plan.splits.length
                        ? `The biggest fit ${plan.largest}. Turn on "Split between two homes" above.`
                        : `The biggest fit ${plan.largest}. Two smaller groups could each find a place.`
                    : allow.length < TRADEOFFS.length
                      ? "Try turning on more of the options above."
                      : mustCount
                        ? "Try fewer must haves, or higher budgets."
                        : "Try higher budgets, or more people sharing."}
              </p>
              <div className="mt-4 space-y-3">
                {plan.scenarios.map((s) => (
                  <HomeCard key={s.rental.id} s={s} />
                ))}
              </div>

              {showSplits && (
                <>
                  <h2 className="mt-10 text-lg font-semibold">
                    {plan.scenarios.length ? "Or split between two homes" : `${plural(plan.splits.length, "way")} to split between two homes`}
                  </h2>
                  <p className="mt-1 text-sm text-muted">Fewest tradeoffs first, then closest together. Who&apos;s where is a starting point; your group decides.</p>
                  <div className="mt-4 space-y-3">
                    {plan.splits.slice(0, allSplits ? undefined : SPLITS_SHOWN).map((s) => (
                      <SplitCard key={s.homes.map((h) => h.rental.id).join("+")} s={s} />
                    ))}
                  </div>
                  {plan.splits.length > SPLITS_SHOWN && (
                    <button
                      type="button"
                      onClick={() => setAllSplits((v) => !v)}
                      className="mt-4 h-10 rounded-full px-4 text-sm font-semibold ring-1 ring-line transition hover:ring-ink"
                    >
                      {allSplits ? "Show fewer" : `Show ${plan.splits.length - SPLITS_SHOWN} more`}
                    </button>
                  )}
                </>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
