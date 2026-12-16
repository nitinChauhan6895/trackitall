"use client";

import Link from "next/link";
import type { Circuit, Exercise } from "@/lib/types";
import { HIIT_EXERCISES } from "@/lib/hiit";
import {
  CARDIO_LIBRARY,
  type Mode,
  modeFor,
  type DraftValueKey,
  type DraftSet,
  type SyncStatus,
  type DraftExercise,
  emptySet,
  fieldDescriptors,
  exerciseHasContent,
  cardTitle,
  summarizeExercise,
} from "./draft";

// ---------- Exercise card ----------

export function StatusChip({ status }: { status: SyncStatus }) {
  if (status === "syncing")
    return (
      <span className="flex items-center gap-1 text-xs font-medium text-muted">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-muted" /> Saving
      </span>
    );
  if (status === "saved")
    return <span className="text-xs font-semibold text-green">✓ Saved</span>;
  if (status === "queued")
    return <span className="text-xs font-semibold text-gold">◷ Offline</span>;
  if (status === "error")
    return <span className="text-xs font-semibold text-gold">! Retry</span>;
  return null;
}

export function ExerciseCard({
  ex,
  onChange,
  onSave,
  onRemove,
  favourite = false,
  onToggleFavourite,
}: {
  ex: DraftExercise;
  onChange: (patch: Partial<DraftExercise>) => void;
  onSave: () => void;
  onRemove: () => void;
  favourite?: boolean;
  /** Absent when favourites aren't available for this card. */
  onToggleFavourite?: () => void;
}) {
  const mode = modeFor(ex.group);
  const favToggle = onToggleFavourite ? <FavouriteToggle on={favourite} onClick={onToggleFavourite} /> : null;
  const expanded = !ex.collapsed;
  // Strength needs a typed name; cardio/HIIT derive their name automatically.
  const canSave =
    exerciseHasContent(ex) && (mode !== "strength" || ex.name.trim() !== "");

  return (
    <div
      className={[
        "elevation-1 flex flex-col overflow-hidden rounded-3xl",
        ex.status === "error" ? "!border-gold/60" : expanded ? "!border-green/35" : "",
      ].join(" ")}
    >
      <button
        type="button"
        onClick={() => onChange({ collapsed: expanded })}
        aria-expanded={expanded}
        className={["flex w-full items-center gap-3 pl-[18px] pr-4 pt-4 text-left", expanded ? "pb-3.5" : "pb-4"].join(" ")}
      >
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate font-display text-xl font-semibold text-ink">{cardTitle(ex)}</span>
            {favourite && <span role="img" aria-label="Favourite" className="h-[7px] w-[7px] shrink-0 rounded-full bg-gold" />}
          </span>
          <span className="truncate text-[13px] text-muted">{summarizeExercise(ex)}</span>
        </span>
        <StatusChip status={ex.status} />
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0 text-muted">
          <path d={expanded ? "M18 15l-6-6-6 6" : "M6 9l6 6 6-6"} />
        </svg>
      </button>

      {expanded && (
        <div className="flex flex-col gap-3.5 px-4 pb-4">
          <ExerciseForm mode={mode} ex={ex} onChange={onChange} footerExtra={favToggle} />
          {mode !== "strength" && favToggle && <div className="-my-1 flex justify-end">{favToggle}</div>}

          <div className="grid grid-cols-[1fr_1.6fr] gap-2.5 border-t border-white/[0.08] pt-3.5">
            <button
              type="button"
              onClick={onRemove}
              className="h-12 rounded-full border border-white/[0.12] text-[15px] font-semibold text-[#D4D4D4] active:bg-white/[0.06]"
            >
              Delete
            </button>
            <button
              type="button"
              disabled={!canSave || ex.status === "syncing"}
              onClick={onSave}
              className="h-12 rounded-full bg-green text-[15px] font-semibold text-ink-inverse transition active:scale-[0.98] disabled:opacity-40"
            >
              {ex.savedId ? "Update" : "Save"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------- Entry form (shared with all modes) ----------

export const SELECT_CLASS =
  "h-12 w-full appearance-none rounded-[14px] border border-white/[0.04] bg-surface-2 px-3.5 pr-9 text-base font-medium text-ink outline-none focus:border-green";
export const INPUT_CLASS =
  "h-12 w-full rounded-[14px] border border-white/[0.04] bg-surface-2 px-3.5 text-base font-medium text-ink outline-none placeholder:text-subtle focus:border-green";

export function ExerciseForm({
  mode,
  ex,
  onChange,
  footerExtra,
}: {
  mode: Mode;
  ex: DraftExercise;
  onChange: (patch: Partial<DraftExercise>) => void;
  /** Shown at the end of the Add set row (strength only). */
  footerExtra?: React.ReactNode;
}) {
  // Cardio/HIIT keep a single inline entry bound to sets[0].
  const entry = ex.sets[0] ?? emptySet();
  function patchEntry(key: DraftValueKey, value: string) {
    const next = { ...entry, [key]: value };
    onChange({ sets: [next, ...ex.sets.slice(1)], status: "draft" });
  }
  function setTimeUnit(timeUnit: "seconds" | "minutes") {
    onChange({ sets: [{ ...entry, timeUnit }, ...ex.sets.slice(1)], status: "draft" });
  }

  const descriptors = fieldDescriptors(mode, ex);

  return (
    <div className="flex flex-col gap-3.5">
      <Field label="Exercise">
        {mode === "cardio" ? (
          <SelectField
            value={ex.name}
            onChange={(v) => {
              const item = CARDIO_LIBRARY.find((i) => i.name === v);
              onChange({
                name: v,
                cardioType: item?.cardioType ?? "generic",
                status: "draft",
              });
            }}
            options={CARDIO_LIBRARY.map((i) => ({ value: i.name, label: i.name }))}
          />
        ) : mode === "hiit" ? (
          <SelectField
            value={ex.name}
            onChange={(v) => onChange({ name: v, status: "draft" })}
            options={HIIT_EXERCISES.map((e) => ({ value: e.name, label: e.name }))}
          />
        ) : (
          <input
            value={ex.name}
            onChange={(e) => onChange({ name: e.target.value, status: "draft" })}
            placeholder="e.g. Bench press"
            className={INPUT_CLASS}
          />
        )}
      </Field>

      {mode === "strength" ? (
        <StrengthSets
          sets={ex.sets}
          onChange={(sets) => onChange({ sets, status: "draft" })}
          footerExtra={footerExtra}
        />
      ) : (
        descriptors.map((d, i) => {
          const isTime = d.kind === "time";
          // Cardio duration gets an explicit min/sec selector so there's no
          // guessing about what a bare number means.
          const isCardioTime = isTime && mode === "cardio";
          return (
            <Field key={d.draftKey} label={d.label} optional={i > 0}>
              <div className="flex items-stretch gap-2">
                <div className="relative flex-1">
                  <input
                    value={entry[d.draftKey]}
                    onChange={(e) => patchEntry(d.draftKey, e.target.value)}
                    type={isTime && !isCardioTime ? "text" : "number"}
                    inputMode={isTime && !isCardioTime ? "text" : "decimal"}
                    min={isTime && !isCardioTime ? undefined : 0}
                    placeholder={
                      isCardioTime
                        ? entry.timeUnit === "minutes"
                          ? "e.g. 30"
                          : "e.g. 90"
                        : isTime
                          ? "hh:mm:ss"
                          : "0"
                    }
                    className={`${INPUT_CLASS} ${d.unit ? "pr-12" : ""}`}
                  />
                  {d.unit && (
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted">
                      {d.unit}
                    </span>
                  )}
                </div>
                {isCardioTime && (
                  <div className="flex shrink-0 overflow-hidden rounded-[14px] border border-white/10">
                    {(["minutes", "seconds"] as const).map((u) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() => setTimeUnit(u)}
                        aria-pressed={entry.timeUnit === u}
                        className={[
                          "px-3 text-sm font-semibold transition",
                          entry.timeUnit === u
                            ? "bg-green text-ink-inverse"
                            : "text-muted active:bg-white/10",
                        ].join(" ")}
                      >
                        {u === "minutes" ? "min" : "sec"}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </Field>
          );
        })
      )}
    </div>
  );
}

export function SelectField({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <div className="relative">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={SELECT_CLASS}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-muted">
        <path d="M6 9l6 6 6-6" />
      </svg>
    </div>
  );
}

export function Field({
  label,
  optional,
  children,
}: {
  label: string;
  optional?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[11px] font-semibold tracking-[0.08em] text-subtle">
        {label.toUpperCase()}
        {optional && <span className="font-normal normal-case tracking-normal"> (optional)</span>}
      </span>
      {children}
    </label>
  );
}

export function StrengthSets({
  sets,
  onChange,
  footerExtra,
}: {
  sets: DraftSet[];
  onChange: (sets: DraftSet[]) => void;
  footerExtra?: React.ReactNode;
}) {
  const inputClass =
    "h-12 w-full min-w-0 rounded-xl border border-white/[0.04] bg-surface-2 px-3 font-display text-lg font-semibold text-ink outline-none placeholder:text-subtle focus:border-[1.5px] focus:border-green";

  function patch(id: string, key: keyof DraftSet, value: string | boolean) {
    onChange(sets.map((s) => (s.id === id ? { ...s, [key]: value } : s)));
  }

  // One-tap repeat of the previous set's numbers.
  function duplicateLast() {
    const last = sets[sets.length - 1];
    const next = emptySet();
    if (last) {
      next.reps = last.reps;
      next.weight = last.weight;
      // isHard deliberately not copied: whether a set was taken to failure is
      // a judgement about that set, not a property of the template.
    }
    onChange([...sets, next]);
  }

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-col gap-2">
        <div className={SET_GRID + " px-0.5 text-[11px] font-semibold tracking-[0.08em] text-subtle"} aria-hidden>
          <span>SET</span>
          <span>REPS</span>
          <span>KG</span>
          <span />
          <span />
        </div>
        {sets.map((s, i) => (
          <div key={s.id} className={SET_GRID + " items-center"}>
            <span className="text-center font-display text-[15px] font-semibold text-green">{i + 1}</span>
            <input
              value={s.reps}
              onChange={(e) => patch(s.id, "reps", e.target.value)}
              type="number"
              inputMode="numeric"
              min={0}
              placeholder="0"
              aria-label={`Set ${i + 1} reps`}
              className={inputClass}
            />
            <input
              value={s.weight}
              onChange={(e) => patch(s.id, "weight", e.target.value)}
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              placeholder="0"
              aria-label={`Set ${i + 1} weight in kg`}
              className={inputClass}
            />
            <button
              type="button"
              onClick={() => patch(s.id, "isHard", !s.isHard)}
              aria-pressed={s.isHard}
              aria-label={`Set ${i + 1}: ${s.isHard ? "hard set" : "mark as hard set"}`}
              title="Hard set — taken to or near failure"
              className={[
                "h-[34px] rounded-[10px] border text-[11px] font-bold tracking-[0.04em] transition active:scale-95",
                s.isHard ? "border-gold bg-gold-soft text-gold" : "border-white/10 text-muted",
              ].join(" ")}
            >
              HARD
            </button>
            <button
              type="button"
              onClick={() => onChange(sets.filter((x) => x.id !== s.id))}
              aria-label={`Remove set ${i + 1}`}
              className="flex h-11 w-8 items-center justify-center text-subtle active:text-gold"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onChange([...sets, emptySet()])}
          className="elevation-2 h-10 rounded-full px-4 text-sm font-semibold text-green active:scale-95"
        >
          Add set
        </button>
        {sets.some((s) => s.reps !== "" || s.weight !== "") && (
          <button
            type="button"
            onClick={duplicateLast}
            className="h-10 rounded-full px-4 text-sm font-semibold text-muted active:opacity-70"
          >
            Repeat last
          </button>
        )}
        {footerExtra && <div className="ml-auto">{footerExtra}</div>}
      </div>
    </div>
  );
}

/** Quiet text toggle from the design: hollow grey dot when off, gold dot when on. */
export function FavouriteToggle({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={[
        "flex h-11 items-center gap-2 pl-2.5 pr-0.5 text-[13px] font-medium active:opacity-70",
        on ? "text-[#D4D4D4]" : "text-subtle",
      ].join(" ")}
    >
      <span
        aria-hidden
        className={[
          "h-2 w-2 shrink-0 rounded-full",
          on ? "bg-gold" : "border-[1.5px] border-[#6E6E6E]",
        ].join(" ")}
      />
      {on ? "Favourite" : "Add to favourites"}
    </button>
  );
}

export const SET_GRID = "grid grid-cols-[24px_1fr_1fr_58px_32px] gap-2";

export function CircuitPanel({
  circuits,
  onLoadCircuit,
}: {
  circuits: Circuit[];
  onLoadCircuit: (c: Circuit) => void;
}) {
  return (
    <div className="rounded-2xl elevation-1 p-3">
      <Link
        href="/circuits/new"
        className="flex flex-col items-center gap-1 rounded-xl border border-dashed border-green/50 px-4 py-3 text-center active:bg-green-tint"
      >
        <span aria-hidden className="text-xl text-green">
          ⊕
        </span>
        <span className="text-sm font-semibold text-green">Create Circuit</span>
      </Link>

      {circuits.length > 0 && (
        <div className="mt-3">
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted">
            My circuits
          </p>
          <ul className="space-y-2">
            {circuits.map((c) => (
              <li
                key={c.id}
                className="flex items-center gap-3 rounded-xl bg-white/[0.05] px-3 py-2.5"
              >
                <span aria-hidden className="text-lg">
                  ⚡
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{c.name}</p>
                  <p className="truncate text-xs text-muted">
                    {c.exercises.length} exercise
                    {c.exercises.length === 1 ? "" : "s"} · {c.set_times.length} set
                    {c.set_times.length === 1 ? "" : "s"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onLoadCircuit(c)}
                  className="shrink-0 rounded-lg bg-green px-3 py-1.5 text-sm font-bold text-ink-inverse active:scale-95"
                >
                  Add
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
