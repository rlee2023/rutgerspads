"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import Icon from "@/components/Icon";
import { NoPhoto, Photo } from "@/components/Photo";
import { rentalHref } from "@/lib/filters";
import { matchGroup, type GroupHome, type Member } from "@/lib/groupMatch";
import { bathsLabel, bedsLabel, fullAddress, mediumPhoto, people as peopleLabel, plural, usd, type Rental } from "@/lib/rentals";

const EMPTY: Member = { name: "", budget: null };

/** The group lives in the address (`?p=Roy:800&p=Tom:1080`), so one link shows everyone the same matches. */
function readUrl(q: URLSearchParams): { members: Member[]; ownRooms: boolean } {
  const members = q.getAll("p").map((v) => {
    const at = v.lastIndexOf(":");
    const budget = Number(v.slice(at + 1));
    return { name: at > 0 ? v.slice(0, at) : "", budget: budget > 0 ? budget : null };
  });
  return { members: members.length ? members : [EMPTY, EMPTY], ownRooms: q.get("own") === "1" };
}

function writeUrl(members: Member[], ownRooms: boolean) {
  const q = new URLSearchParams();
  for (const m of members) if (m.name.trim() || m.budget) q.append("p", `${m.name.trim()}:${m.budget ?? ""}`);
  if (ownRooms) q.set("own", "1");
  // Colons are safe in a query; leaving them readable keeps the shared link legible (`p=Roy:800`).
  const qs = q.toString().replace(/%3A/gi, ":");
  window.history.replaceState(null, "", qs ? `/group?${qs}` : "/group");
}

function HomeCard({ home: h, groupSize, ownRooms }: { home: GroupHome; groupSize: number; ownRooms: boolean }) {
  const r = h.rental;
  const evenWorks = h.overEven.length === 0 && h.leftover >= 0;
  return (
    <article className="group relative grid grid-cols-[112px_minmax(0,1fr)] gap-4 rounded-2xl bg-white p-3 ring-1 ring-line transition hover:ring-ink sm:grid-cols-[168px_minmax(0,1fr)]">
      <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-wash sm:aspect-auto sm:h-full sm:min-h-[132px]">
        {r.photos.length ? <Photo src={mediumPhoto(r.photos[0])} alt={fullAddress(r)} className="absolute inset-0" /> : <NoPhoto compact />}
      </div>
      <div className="min-w-0 py-1 pr-1">
        <h3 className="truncate text-[15px] font-semibold sm:text-base">
          <Link
            href={rentalHref(r.id, { basis: ownRooms ? "singles" : "shared", people: groupSize, upTo: null })}
            className="after:absolute after:inset-0 group-hover:underline">
            {fullAddress(r)}
          </Link>
        </h3>
        <p className="mt-0.5 text-[13px] text-muted">
          <b className="text-[15px] font-bold text-ink">{usd(r.rent)}</b>/mo · {bedsLabel(r.beds)} · {bathsLabel(r.baths)} · Fits {r.legalOccupancy}
          {h.ownRooms ? " · a bedroom each" : ` · ${r.beds} bedrooms for ${groupSize}`}
        </p>

        {evenWorks ? (
          <p className="mt-2.5 flex items-center gap-1.5 text-sm">
            <Icon name="check" className="size-4 shrink-0 text-[#1f6b3e]" strokeWidth={2.5} />
            <span>
              <b>{usd(h.even)} each</b> split evenly, within everyone&apos;s budget
            </span>
          </p>
        ) : h.leftover >= 0 ? (
          <div className="mt-2.5 text-sm">
            <p>
              {/* Whole dollars can leave the even shares a dollar apart; then it's "about". */}
              <b>
                {new Set(h.shares.filter((s) => !s.atMax).map((s) => s.share)).size > 1 ? "About " : ""}
                {usd(Math.max(...h.shares.map((s) => s.share)))} each
              </b>
              <span className="text-muted">
                {" "}
                — except {h.shares.filter((s) => s.atMax).map((s) => s.name).join(" and ")}, who {h.shares.filter((s) => s.atMax).length === 1 ? "pays" : "pay"} their max
              </span>
            </p>
            <p className="mt-1.5 flex flex-wrap gap-1.5">
              {h.shares.map((s) => (
                <span key={s.name} className={`rounded-full px-2.5 py-1 text-xs ${s.atMax ? "bg-[#fff4e5] text-[#8a5a00]" : "bg-wash"}`}>
                  {s.name} <b className="font-semibold">{usd(s.share)}</b>
                </span>
              ))}
            </p>
          </div>
        ) : (
          <p className="mt-2.5 text-sm">
            <b>{usd(-h.leftover)} over</b> your combined budget <span className="text-muted">· {usd(h.even)} each split evenly</span>
          </p>
        )}
        {h.leftover >= 0 && <p className="mt-2 text-xs text-muted">{usd(h.leftover)}/mo under what you can pay together</p>}
      </div>
    </article>
  );
}

/**
 * Group match: everyone adds their name and the most they can pay, and the homes that fit all of
 * them come back — with how to split each one so nobody pays more than their own max.
 */
export default function GroupMatch({ rentals }: { rentals: Rental[] }) {
  // A shared link opens with the group already filled in; edits keep the address current.
  const params = useSearchParams();
  const [initial] = useState(() => readUrl(new URLSearchParams(params.toString())));
  const [members, setMembers] = useState<Member[]>(initial.members);
  const [ownRooms, setOwnRooms] = useState(initial.ownRooms);
  const [copied, setCopied] = useState(false);
  useEffect(() => writeUrl(members, ownRooms), [members, ownRooms]);

  const result = useMemo(() => matchGroup(rentals, members, { ownRooms }), [rentals, members, ownRooms]);
  const n = result.people.length;

  const update = (i: number, patch: Partial<Member>) => setMembers((ms) => ms.map((m, j) => (j === i ? { ...m, ...patch } : m)));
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
          Add everyone and the most each of you can pay per month. You&apos;ll see the homes that fit all of you, and how to split the rent so
          nobody goes over their budget.
        </p>
      </div>

      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)] lg:gap-12">
        {/* The group */}
        <section aria-label="Your group" className="rounded-2xl bg-white p-5 ring-1 ring-line lg:sticky lg:top-24">
          <div className="grid grid-cols-[minmax(0,1fr)_120px_32px] gap-2 px-1 text-xs font-semibold text-muted">
            <span>Name</span>
            <span>Max per month</span>
          </div>
          <ul className="mt-2 space-y-2">
            {members.map((m, i) => (
              <li key={i} className="grid grid-cols-[minmax(0,1fr)_120px_32px] items-center gap-2">
                <input
                  value={m.name}
                  onChange={(e) => update(i, { name: e.target.value })}
                  placeholder={`Person ${i + 1}`}
                  aria-label={`Person ${i + 1} name`}
                  autoComplete="off"
                  className="h-11 min-w-0 rounded-xl border border-line px-3 text-[15px] outline-none transition-colors placeholder:text-muted focus:border-ink"
                />
                <label className="flex h-11 items-center gap-1 rounded-xl border border-line px-3 text-[15px] transition-colors focus-within:border-ink">
                  <span className={m.budget ? "text-ink" : "text-muted"}>$</span>
                  <input
                    value={m.budget ?? ""}
                    onChange={(e) => {
                      const v = Number(e.target.value.replace(/\D/g, "").slice(0, 5));
                      update(i, { budget: v > 0 ? v : null });
                    }}
                    inputMode="numeric"
                    placeholder="900"
                    aria-label={`${m.name.trim() || `Person ${i + 1}`}'s budget per month`}
                    className="w-full min-w-0 bg-transparent tabular-nums outline-none placeholder:text-muted"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setMembers((ms) => (ms.length > 1 ? ms.filter((_, j) => j !== i) : [EMPTY]))}
                  aria-label={`Remove ${m.name.trim() || `person ${i + 1}`}`}
                  className="grid size-8 place-items-center rounded-full text-muted transition-colors hover:bg-wash hover:text-ink"
                >
                  <Icon name="close" className="size-4" strokeWidth={2} />
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => setMembers((ms) => [...ms, EMPTY])}
            className="mt-3 inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold transition-colors hover:bg-wash"
          >
            <Icon name="plus" className="size-4" strokeWidth={2.25} />
            Add person
          </button>

          <label className="mt-4 flex cursor-pointer items-center justify-between gap-4 border-t border-line pt-4">
            <span>
              <span className="block text-sm font-semibold">Singles only</span>
              <span className="block text-[13px] text-muted">Everyone gets their own bedroom.</span>
            </span>
            <input type="checkbox" checked={ownRooms} onChange={(e) => setOwnRooms(e.target.checked)} className="size-[18px] accent-scarlet" />
          </label>

          {n > 0 && (
            <div className="mt-4 rounded-xl bg-wash px-4 py-3 text-sm">
              <p>
                <b>{peopleLabel(n)}</b> · <b>{usd(result.total)}</b>/mo together
              </p>
              {n > 1 && <p className="mt-0.5 text-muted">An even split works up to {usd(result.evenMax)} each.</p>}
              <p className="mt-2 font-semibold">
                {result.matches.length ? `${plural(result.matches.length, "home")} ${result.matches.length === 1 ? "fits" : "fit"}` : "No exact matches yet"}
                {result.close.length > 0 && <span className="font-normal text-muted"> · {result.close.length} just over</span>}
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

        {/* The matches */}
        <section aria-live="polite" aria-label="Homes that fit your group">
          {n === 0 ? (
            <div className="rounded-2xl bg-wash px-6 py-12 text-center">
              <Icon name="users" className="mx-auto size-8 text-muted" strokeWidth={1.6} />
              <p className="mt-3 font-semibold">Add a budget to start</p>
              <p className="mt-1 text-sm text-muted">Matches show up here as you type.</p>
            </div>
          ) : (
            <>
              <h2 className="text-lg font-semibold">
                {result.matches.length
                  ? `${plural(result.matches.length, "home")} ${result.matches.length === 1 ? "fits" : "fit"} your group`
                  : "Nothing fits everyone's budget yet"}
              </h2>
              {!result.matches.length && (
                <p className="mt-1 text-sm text-muted">
                  {result.close.length ? "These are close." : ownRooms ? "Try turning off Singles only." : "Try a higher budget or a smaller group."}
                </p>
              )}
              <div className="mt-4 space-y-3">
                {result.matches.map((h) => (
                  <HomeCard key={h.rental.id} home={h} groupSize={n} ownRooms={ownRooms} />
                ))}
              </div>
              {result.close.length > 0 && (
                <>
                  <h2 className="mt-10 text-lg font-semibold">Just over budget</h2>
                  <p className="mt-1 text-sm text-muted">Within 10% of what you can pay together.</p>
                  <div className="mt-4 space-y-3">
                    {result.close.map((h) => (
                      <HomeCard key={h.rental.id} home={h} groupSize={n} ownRooms={ownRooms} />
                    ))}
                  </div>
                </>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
