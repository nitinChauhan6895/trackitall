"use client";

import { useState } from "react";
import { MUSCLE_GROUPS, MUSCLE_GROUP_LABELS, type MuscleGroup } from "@/lib/types";
import { fuzzySearch } from "@/lib/fuzzy";
import { SEARCH_INDEX, modeFor, type DraftExercise } from "./draft";

export const SEARCH_CLASS =
  "elevation-1 flex h-14 items-center gap-3 rounded-[18px] px-[18px] focus-within:border-green/60";

// Library search across every group. A miss offers to add the text as a
// custom exercise under a chosen muscle group.
export function ExerciseSearch({
  query,
  onQuery: setQuery,
  scope,
  onAdd,
}: {
  query: string;
  onQuery: (q: string) => void;
  /** An open muscle group: the search then filters that group's list below. */
  scope: MuscleGroup | null;
  onAdd: (group: MuscleGroup, init: Partial<DraftExercise>) => void;
}) {
  const [pickingGroup, setPickingGroup] = useState(false);
  const q = scope ? "" : query.trim();
  // Typo-tolerant: "benchpres", "sqaut" and "rdl" all find their exercise.
  const results = q ? fuzzySearch(SEARCH_INDEX, q, (e) => e.item.name, 30).map((r) => r.item) : [];

  function add(group: MuscleGroup, init: Partial<DraftExercise>) {
    onAdd(group, init);
    setQuery("");
    setPickingGroup(false);
  }

  return (
    <div className="flex flex-col gap-2.5">
      <label className={SEARCH_CLASS}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden className="shrink-0 text-muted">
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5" />
        </svg>
        <span className="sr-only">{scope ? `Search ${MUSCLE_GROUP_LABELS[scope]} exercises` : "Search all exercises"}</span>
        <input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPickingGroup(false);
          }}
          placeholder={scope ? `Search ${MUSCLE_GROUP_LABELS[scope]} exercises…` : "Search all exercises…"}
          className="min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-muted"
        />
      </label>

      {q && (
        <ul className="flex flex-col gap-2.5">
          {results.length > 0 && (
            <li>
              <ul className="elevation-1 flex flex-col rounded-3xl">
                {results.map(({ group: g, item }) => (
                  <li key={`${g}:${item.name}`} className="border-b border-surface-2 last:border-0">
                    <button
                      type="button"
                      onClick={() => add(g, item.cardioType ? { name: item.name, cardioType: item.cardioType } : { name: item.name })}
                      className="flex w-full items-center gap-3 py-3 pl-[18px] pr-3 text-left active:bg-white/[0.04]"
                    >
                      <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
                        <span className="truncate text-[15px] font-semibold text-ink">{item.name}</span>
                        <span className="text-xs text-muted">{MUSCLE_GROUP_LABELS[g]}</span>
                      </span>
                      <span className="elevation-2 flex h-9 shrink-0 items-center rounded-full px-3.5 text-[13px] font-semibold text-green">
                        Add
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </li>
          )}
          {results.length === 0 && (
            <li className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => setPickingGroup((v) => !v)}
                aria-expanded={pickingGroup}
                className="elevation-1 pressable flex w-full items-center gap-3 rounded-2xl px-4 py-3.5 text-left"
              >
                <span className="min-w-0 flex-1 text-[15px] text-ink">
                  Add <span className="font-semibold">“{q}”</span> as a custom exercise
                </span>
                <PlusMark />
              </button>
              {pickingGroup && (
                <div className="flex flex-col gap-2 px-1">
                  <span className="text-xs text-muted">Which muscle group?</span>
                  <div className="flex flex-wrap gap-2">
                    {MUSCLE_GROUPS.filter((g) => modeFor(g) === "strength").map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => add(g, { name: q })}
                        className="elevation-2 rounded-full px-3.5 py-2 text-sm text-ink active:bg-white/10"
                      >
                        {MUSCLE_GROUP_LABELS[g]}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

export function PlusMark() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden className="shrink-0 text-green">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}
