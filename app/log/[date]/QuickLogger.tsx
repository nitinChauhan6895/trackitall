"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CARDIO_TYPE_LABELS,
  MUSCLE_GROUPS,
  MUSCLE_GROUP_LABELS,
  type CardioType,
  type Circuit,
  type Exercise,
  type MuscleGroup,
} from "@/lib/types";
import { deleteExerciseById, upsertExercise } from "@/app/actions";
import { enqueue, isOffline, removeQueuedOps } from "@/lib/offlineQueue";
import {
  addFavourite,
  favouriteKey,
  fetchFavourites,
  fetchLogContext,
  qk,
  removeFavourite,
  type FavouriteExercise,
  type MonthSummary,
} from "@/lib/browserData";
import { toDateKey } from "@/lib/date";
import {
  modeFor,
  type SyncStatus,
  type DraftExercise,
  newExercise,
  shortDate,
  toSetInput,
  exerciseHasContent,
  draftFromMetrics,
  sessionSummary,
  draftFromSaved,
} from "./draft";
import { ExerciseSearch } from "./ExerciseSearch";
import { MuscleGroups } from "./MuscleGroups";
import { ExerciseCard } from "./ExerciseCard";

export default function QuickLogger({
  date,
  circuits = [],
}: {
  date: string;
  circuits?: Circuit[];
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [items, setItems] = useState<DraftExercise[]>([]);
  const [finishing, setFinishing] = useState(false);
  const [finishError, setFinishError] = useState("");

  // Latest state for async callbacks + in-flight save promises.
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const inflight = useRef(new Map<string, Promise<void>>());

  function update(id: string, patch: Partial<DraftExercise>) {
    setItems((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  }

  function addExercises(group: MuscleGroup, inits: Partial<DraftExercise>[]) {
    const collapsed = inits.length > 1;
    setItems((prev) => [
      ...prev,
      ...inits.map((init) => newExercise(group, { collapsed, ...init })),
    ]);
  }

  // Search text and the open muscle group live here so the search bar can
  // narrow to that group's exercises while it's open.
  const [query, setQuery] = useState("");
  const [openGroup, setOpenGroup] = useState<MuscleGroup | null>(null);

  // Favourite exercises (per user). null = feature unavailable (migration 024
  // not run, or offline with nothing cached): the UI simply hides it.
  const { data: favourites } = useQuery({
    queryKey: qk.favourites(),
    queryFn: fetchFavourites,
    retry: false,
  });
  const favList = favourites ?? [];
  const favEnabled = Array.isArray(favourites);
  const favSet = new Set(favList.map((f) => favouriteKey(f.muscle_group, f.name)));

  async function toggleFavourite(group: MuscleGroup, name: string, cardioType?: string | null) {
    const key = favouriteKey(group, name);
    const on = favSet.has(key);
    const prev = queryClient.getQueryData<FavouriteExercise[] | null>(qk.favourites());
    queryClient.setQueryData<FavouriteExercise[] | null>(qk.favourites(), (old) => {
      const list = old ?? [];
      return on
        ? list.filter((f) => favouriteKey(f.muscle_group, f.name) !== key)
        : [...list, { muscle_group: group, name: name.trim(), cardio_type: cardioType ?? null }];
    });
    try {
      if (on) await removeFavourite(group, name);
      else await addFavourite({ muscle_group: group, name, cardio_type: cardioType ?? null });
    } catch {
      queryClient.setQueryData(qk.favourites(), prev);
    } finally {
      queryClient.invalidateQueries({ queryKey: qk.favourites() });
    }
  }

  // Last-trained dates and the previous session. Offline or signed out this
  // simply stays empty: tiles read "Not trained yet" and Quick start hides.
  const { data: context } = useQuery({
    queryKey: qk.logContext(date),
    queryFn: () => fetchLogContext(date),
    retry: false,
  });

  // Quick start: the previous session's exercises and sets become drafts the
  // user edits; nothing is saved until they save a card or tap Done.
  function repeatPrevious() {
    const prev = context?.previous;
    if (!prev) return;
    setItems((cur) => [...cur, ...prev.exercises.map(draftFromSaved)]);
  }

  // Load a saved circuit's exercises as HIIT draft cards.
  function loadCircuit(c: Circuit) {
    addExercises(
      "hiit",
      c.exercises.map((ce) => ({
        name: ce.name,
        sets: [draftFromMetrics(ce.metrics)],
        collapsed: true,
      })),
    );
  }

  // Optimistic save: collapse instantly, sync in the background.
  function saveExercise(id: string): Promise<void> | undefined {
    const ex = itemsRef.current.find((e) => e.id === id);
    if (!ex || ex.status === "syncing") return inflight.current.get(id);
    const mode = modeFor(ex.group);
    const name =
      ex.name.trim() || (mode === "cardio" ? CARDIO_TYPE_LABELS[ex.cardioType] : "");
    if (!name) return;

    update(id, { collapsed: true, status: "syncing", name });
    const payload = {
      id: ex.savedId,
      date,
      muscle_group: ex.group,
      cardio_type: mode === "cardio" ? ex.cardioType : null,
      name,
      sets: ex.sets.map((s) => toSetInput(mode, ex, s)),
    };
    const p = upsertExercise(payload)
      .then(({ id: savedId }) => {
        update(id, { savedId, status: "saved" });
      })
      .catch(async () => {
        // Offline → keep the write, sync on reconnect. Genuine error → surface.
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          // replaceKey: saving this draft again while still offline must
          // REPLACE the queued op — the draft has no server id, so a second
          // queued upsert would insert a duplicate when the queue syncs.
          await enqueue("upsertExercise", payload, { replaceKey: ex.id });
          // Write it into the day's local cache too, so the day view shows the
          // exercise straight away instead of looking empty until it syncs.
          queryClient.setQueryData<Exercise[]>(qk.day(date), (prev) => {
            const pending: Exercise = {
              id: `pending-${ex.id}`,
              user_id: "",
              workout_date: date,
              muscle_group: ex.group,
              name,
              cardio_type: mode === "cardio" ? ex.cardioType : null,
              position: (prev?.length ?? 0) + 1,
              created_at: new Date().toISOString(),
              sets: payload.sets.map((s, i) => ({
                id: `pending-${ex.id}-${i}`,
                position: i,
                reps: s.reps ?? null,
                weight_kg: s.weight_kg ?? null,
                distance_km: s.distance_km ?? null,
                distance_m: s.distance_m ?? null,
                speed_kmh: s.speed_kmh ?? null,
                time_seconds: s.time_seconds ?? null,
                calories: s.calories ?? null,
                incline: s.incline ?? null,
                resistance: s.resistance ?? null,
                sets_count: s.sets_count ?? null,
                height: s.height ?? null,
                floors: s.floors ?? null,
              })),
            } as Exercise;
            const rest = (prev ?? []).filter((e) => e.id !== pending.id);
            return [...rest, pending];
          });
          // And the home calendar's month summary, so the day fills in even
          // before the queue syncs.
          const [yy, mm] = [Number(date.slice(0, 4)), Number(date.slice(5, 7))];
          queryClient.setQueryData<MonthSummary>(qk.month(yy, mm), (prev) => {
            const cur = prev?.[date] ?? [];
            if (cur.includes(ex.group)) return prev;
            return { ...(prev ?? {}), [date]: [...cur, ex.group] };
          });
          update(id, { status: "queued" });
        } else {
          update(id, { status: "error" });
        }
      })
      .finally(() => {
        inflight.current.delete(id);
      });
    inflight.current.set(id, p);
    return p;
  }

  function removeExercise(ex: DraftExercise) {
    // Optimistic removal; the server delete runs in the background.
    setItems((prev) => prev.filter((e) => e.id !== ex.id));

    if (ex.status === "queued") {
      // Never reached the server — cancel the queued insert (or syncing would
      // resurrect it) and drop its pending entry from the day cache.
      removeQueuedOps(ex.id).catch(() => {});
      queryClient.setQueryData<Exercise[]>(qk.day(date), (prev) =>
        (prev ?? []).filter((e) => e.id !== `pending-${ex.id}`),
      );
    }

    if (ex.savedId) {
      deleteExerciseById(ex.savedId, date).catch(() => {
        // Offline: queue the delete, or the exercise comes back on next sync.
        if (isOffline()) {
          enqueue("deleteExercise", { id: ex.savedId, date }).catch(() => {});
        }
      });
    }
  }

  async function finish() {
    setFinishing(true);
    setFinishError("");

    // Kick off any open card that still has content, then wait for everything.
    const done = new Set<SyncStatus>(["saved", "syncing", "queued"]);
    for (const ex of itemsRef.current) {
      if (!done.has(ex.status) && exerciseHasContent(ex)) {
        saveExercise(ex.id);
      }
    }
    await Promise.allSettled(Array.from(inflight.current.values()));

    if (itemsRef.current.some((e) => e.status === "error")) {
      setFinishError("Some exercises couldn't be saved — tap them to retry.");
      setFinishing(false);
      return;
    }
    // Queued items count as saved — they'll sync on reconnect.
    const savedAny = itemsRef.current.some((e) => e.savedId || e.status === "queued");
    router.push(savedAny ? `/day/${date}` : "/");
    router.refresh();
  }

  // Group cards into sections following the canonical muscle-group order.
  const groupsInUse = MUSCLE_GROUPS.filter((g) => items.some((e) => e.group === g));
  const isToday = date === toDateKey(new Date());
  const previous = context?.previous ?? null;

  return (
    <main className="flex flex-1 flex-col gap-5 px-4 pb-12 safe-top">
      {/* Top bar */}
      <div className="flex items-center gap-3 pt-4">
        <button type="button" onClick={() => router.back()} aria-label="Back" className={GLASS_BUTTON + " w-11 shrink-0 text-ink"}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
        </button>
        <div className="flex min-w-0 flex-1 flex-col gap-px">
          <span className="text-[15px] font-semibold">Log workout</span>
          <span className="text-[13px] text-muted">{shortDate(date)}</span>
        </div>
        <button
          type="button"
          onClick={finish}
          disabled={finishing}
          className={GLASS_BUTTON + " px-[18px] text-[15px] font-semibold text-green disabled:opacity-60"}
        >
          {finishing ? "Saving…" : "Done"}
        </button>
      </div>
      {finishError && <p className="-mt-2 text-center text-sm font-medium text-gold">{finishError}</p>}

      {/* Headline */}
      <header className="flex flex-col gap-1.5 px-1 pt-1">
        <h1 className="font-display text-[34px] font-bold leading-[1.05] tracking-[-0.03em]">
          What did you
          <br />
          <span className="text-green">{isToday ? "train today?" : "train that day?"}</span>
        </h1>
        <p className="text-sm text-muted">Pick a muscle group or search the library.</p>
      </header>

      <ExerciseSearch
        query={query}
        onQuery={setQuery}
        scope={openGroup}
        onAdd={(g, init) => addExercises(g, [init])}
      />

      {/* Favourites: one tap adds the exercise to this log. Always shown (when
          the feature is available) so it's discoverable; empty -> a hint. */}
      {favEnabled && !query.trim() && (
        <section className="flex flex-col gap-2.5">
          <div className="flex items-baseline justify-between px-1">
            <span className="text-xs font-semibold tracking-[0.08em] text-muted">FAVOURITES</span>
            {favList.length > 0 && <span className="text-xs text-subtle">tap to add</span>}
          </div>
          {favList.length === 0 ? (
            <p className="flex items-start gap-2.5 rounded-2xl border border-dashed border-white/15 px-4 py-3 text-[13px] leading-[1.45] text-muted">
              <span aria-hidden className="mt-[5px] h-2 w-2 shrink-0 rounded-full border-[1.5px] border-[#6E6E6E]" />
              <span>
                Tap <span className="font-semibold text-ink">Add to favourites</span> on an exercise to pin it here for one-tap adding.
              </span>
            </p>
          ) : (
          <div className="flex flex-wrap gap-2">
            {favList.map((f) => (
              <button
                key={favouriteKey(f.muscle_group, f.name)}
                type="button"
                onClick={() =>
                  addExercises(f.muscle_group, [
                    f.cardio_type ? { name: f.name, cardioType: f.cardio_type as CardioType } : { name: f.name },
                  ])
                }
                aria-label={`Add ${f.name}`}
                className="elevation-1 pressable flex h-10 items-center gap-2 rounded-full px-3.5 text-sm font-medium text-ink"
              >
                <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-gold" />
                {f.name}
              </button>
            ))}
          </div>
          )}
        </section>
      )}

      {/* Today's log */}
      {items.length > 0 && (
        <section className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between px-1">
            <h2 className="font-display text-xl font-semibold">{isToday ? "Today's log" : "This day's log"}</h2>
            <span className="text-[13px] text-muted">
              {items.length} {items.length === 1 ? "exercise" : "exercises"}
            </span>
          </div>
          {groupsInUse.map((g) => (
            <div key={g} className="flex flex-col gap-3">
              <h3 className="px-1 text-xs font-semibold uppercase tracking-[0.08em] text-muted">{MUSCLE_GROUP_LABELS[g]}</h3>
              {items
                .filter((e) => e.group === g)
                .map((ex) => (
                  <ExerciseCard
                    key={ex.id}
                    ex={ex}
                    onChange={(patch) => update(ex.id, patch)}
                    onSave={() => saveExercise(ex.id)}
                    onRemove={() => removeExercise(ex)}
                    favourite={favSet.has(favouriteKey(ex.group, ex.name))}
                    onToggleFavourite={
                      favEnabled && modeFor(ex.group) !== "hiit" && ex.name.trim()
                        ? () => toggleFavourite(ex.group, ex.name, ex.cardioType)
                        : undefined
                    }
                  />
                ))}
            </div>
          ))}
        </section>
      )}

      {/* Quick start: repeat the previous session. Hidden once the log has
          exercises (it's a starting point) or when there's nothing to repeat. */}
      {previous && items.length === 0 && (
        <section className="elevation-1 flex items-center gap-3.5 rounded-3xl py-4 pl-[18px] pr-4">
          <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
            <span className="text-xs font-semibold tracking-[0.08em] text-muted">QUICK START</span>
            <span className="text-base font-semibold">Repeat {shortDate(previous.date)}</span>
            <span className="text-[13px] text-muted">{sessionSummary(previous.exercises)}</span>
          </span>
          <button
            type="button"
            onClick={repeatPrevious}
            className="h-11 shrink-0 rounded-full bg-green px-[18px] text-sm font-semibold text-ink-inverse transition active:scale-95"
          >
            Repeat
          </button>
        </section>
      )}

      <MuscleGroups
        date={date}
        lastTrained={context?.lastTrained ?? {}}
        group={openGroup}
        onGroup={(g) => {
          setOpenGroup(g);
          setQuery("");
        }}
        query={query}
        favSet={favSet}
        circuits={circuits}
        onAdd={(g, init) => addExercises(g, [init])}
        onLoadCircuit={loadCircuit}
      />

      <p className="text-center text-xs text-subtle">Exercises save automatically</p>
    </main>
  );
}

const GLASS_BUTTON =
  "elevation-3 flex h-11 items-center justify-center rounded-full bg-white/[0.08] active:bg-white/15";
