"use client";

import { useState } from "react";
import { MUSCLE_GROUPS, MUSCLE_GROUP_LABELS, type Circuit, type MuscleGroup } from "@/lib/types";
import { libraryFor } from "@/lib/presets";
import { favouriteKey } from "@/lib/browserData";
import { fuzzySearch } from "@/lib/fuzzy";
import { modeFor, type DraftExercise, lastTrainedLabel } from "./draft";
import { PlusMark } from "./ExerciseSearch";
import { CircuitPanel } from "./ExerciseCard";

// Muscle-group tiles with how long ago each was trained. Tapping one shows
// its exercise library in place; each exercise adds with one tap.
export function MuscleGroups({
  date,
  lastTrained,
  group,
  onGroup: setGroup,
  query,
  favSet,
  circuits,
  onAdd,
  onLoadCircuit,
}: {
  date: string;
  lastTrained: Partial<Record<MuscleGroup, string>>;
  group: MuscleGroup | null;
  onGroup: (g: MuscleGroup | null) => void;
  /** The search bar's text: narrows the open group's list. */
  query: string;
  favSet: Set<string>;
  circuits: Circuit[];
  onAdd: (group: MuscleGroup, init: Partial<DraftExercise>) => void;
  onLoadCircuit: (c: Circuit) => void;
}) {
  const [added, setAdded] = useState<Set<string>>(new Set());

  if (group) {
    const mode = modeFor(group);
    const q = query.trim();
    const library = libraryFor(group);
    // Typed text filters this group only; favourites come first either way.
    const matched = q ? fuzzySearch(library, q, (i) => i.name, 60).map((r) => r.item) : library;
    const list = [...matched].sort(
      (a, b) => Number(favSet.has(favouriteKey(group, b.name))) - Number(favSet.has(favouriteKey(group, a.name))),
    );
    const canAddCustom = mode === "strength" && q !== "" && !library.some((i) => i.name.toLowerCase() === q.toLowerCase());
    return (
      <section className="flex flex-col gap-3">
        <div className="flex items-center gap-3 px-1">
          <button
            type="button"
            onClick={() => {
              setGroup(null);
              setAdded(new Set());
            }}
            className="flex items-center gap-1 text-sm font-semibold text-green active:opacity-70"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M15 18l-6-6 6-6" />
            </svg>
            All groups
          </button>
        </div>
        <div className="flex items-baseline justify-between px-1">
          <h2 className="font-display text-xl font-semibold">{MUSCLE_GROUP_LABELS[group]}</h2>
          <span className="text-xs text-muted">{q ? `${list.length} ${list.length === 1 ? "match" : "matches"}` : "tap to add"}</span>
        </div>
        {mode === "hiit" && !q && <CircuitPanel circuits={circuits} onLoadCircuit={onLoadCircuit} />}
        {list.length === 0 ? (
          !canAddCustom && (
            <p className="rounded-3xl border border-dashed border-white/15 px-4 py-6 text-center text-sm text-muted">
              No {MUSCLE_GROUP_LABELS[group]} exercises match &ldquo;{q}&rdquo;.
            </p>
          )
        ) : (
        <ul className="elevation-1 flex flex-col rounded-3xl">
          {list.map((item) => {
            const on = added.has(item.name);
            const fav = favSet.has(favouriteKey(group, item.name));
            return (
              <li key={item.name} className="border-b border-surface-2 last:border-0">
                <button
                  type="button"
                  onClick={() => {
                    onAdd(group, item.cardioType ? { name: item.name, cardioType: item.cardioType } : { name: item.name });
                    setAdded((prev) => new Set(prev).add(item.name));
                  }}
                  className="flex w-full items-center justify-between gap-3 px-[18px] py-3.5 text-left active:bg-white/[0.04]"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="truncate font-medium text-ink">{item.name}</span>
                    {fav && <span role="img" aria-label="Favourite" className="h-[7px] w-[7px] shrink-0 rounded-full bg-gold" />}
                  </span>
                  {on ? <span className="shrink-0 text-xs font-semibold text-green">Added</span> : <PlusMark />}
                </button>
              </li>
            );
          })}
        </ul>
        )}
        {canAddCustom && (
          <button
            type="button"
            onClick={() => {
              onAdd(group, { name: q });
              setAdded((prev) => new Set(prev).add(q));
            }}
            className="elevation-1 pressable flex w-full items-center gap-3 rounded-2xl px-4 py-3.5 text-left"
          >
            <span className="min-w-0 flex-1 text-[15px] text-ink">
              Add <span className="font-semibold">&ldquo;{q}&rdquo;</span> as a custom {MUSCLE_GROUP_LABELS[group]} exercise
            </span>
            {added.has(q) ? <span className="shrink-0 text-xs font-semibold text-green">Added</span> : <PlusMark />}
          </button>
        )}
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between px-1">
        <h2 className="font-display text-xl font-semibold">Muscle groups</h2>
        <span className="text-xs text-muted">last trained</span>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        {MUSCLE_GROUPS.map((g) => {
          const { text, stale } = lastTrainedLabel(lastTrained[g], date);
          return (
            <button
              key={g}
              type="button"
              onClick={() => setGroup(g)}
              className={[
                "elevation-1 pressable flex min-h-[92px] flex-col items-start justify-between gap-2 rounded-[22px] p-4 text-left",
                // Not trained this week: gold border + faint gold tint.
                stale ? "!border-gold/40 !bg-gold-faint" : "",
              ].join(" ")}
            >
              <span className="font-display text-xl font-semibold leading-tight">{MUSCLE_GROUP_LABELS[g]}</span>
              <span className="text-xs text-muted">{text}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
