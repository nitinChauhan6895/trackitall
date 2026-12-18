"use client";

import { useState } from "react";
import StickyBottom from "@/components/StickyBottom";
import { saveHabit } from "@/app/actions";
import {
  CADENCES,
  DOW_LABELS,
  habitColor,
  HABIT_CATEGORIES,
  HABIT_ICONS,
  KINDS,
  type Cadence,
  type Habit,
  type HabitKind,
} from "@/lib/habits";
import { DOW } from "./shared";


// ---------------- create / edit ----------------

const FIELD =
  "elevation-2 h-[52px] w-full rounded-2xl px-4 text-base text-ink outline-none placeholder:text-subtle focus:border-green/60";
const LABEL = "px-0.5 text-xs font-semibold tracking-[0.08em] text-muted";

function Step({ n, label, children }: { n: string; label: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <span className="flex items-baseline gap-2.5 px-1">
        <span className="font-display text-sm font-semibold text-green">{n}</span>
        <span className="text-xs font-semibold tracking-[0.08em] text-muted">{label}</span>
      </span>
      {children}
    </section>
  );
}

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <span className={LABEL}>{label}</span>
      <div role="radiogroup" aria-label={label} className="elevation-2 grid grid-cols-2 gap-1 rounded-2xl p-1">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            onClick={() => onChange(o.value)}
            className={[
              "h-11 rounded-xl text-sm transition",
              value === o.value ? "bg-[#3A3A3A] font-semibold text-ink" : "font-medium text-muted",
            ].join(" ")}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function EditView({
  habit,
  onDone,
  onCancel,
}: {
  habit?: Habit;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(habit?.name ?? "");
  const [description, setDescription] = useState(habit?.description ?? "");
  // Icon and colour aren't edited in the redesigned form; existing habits
  // keep theirs and new ones get the defaults.
  const icon = habit?.icon ?? HABIT_ICONS[0];
  const color = habitColor(habit?.color);
  const [cadence, setCadence] = useState<Cadence>(habit?.cadence ?? "daily");
  const [kind, setKind] = useState<HabitKind>(habit?.kind ?? "count");
  const [category, setCategory] = useState(habit?.category ?? "");
  // Timer targets are stored in seconds; the form talks in minutes.
  const [target, setTarget] = useState(
    String(
      habit
        ? habit.kind === "timer"
          ? Math.round(habit.target_per_period / 60)
          : habit.target_per_period
        : 1,
    ),
  );
  const [unit, setUnit] = useState(habit?.unit ?? "");
  const [reminder, setReminder] = useState(habit?.reminder_time ?? "");
  const [reminderDow, setReminderDow] = useState<number | null>(habit?.reminder_dow ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (!name.trim()) return setError("Give the habit a name.");
    setBusy(true);
    setError("");
    try {
      const n = Math.max(1, Number(target) || 1);
      await saveHabit({
        id: habit?.id,
        name,
        description,
        icon,
        color,
        cadence,
        kind,
        category: category || null,
        target_per_period: kind === "timer" ? n * 60 : n,
        unit: kind === "timer" ? "min" : unit,
        reminder_time: reminder || null,
        reminder_dow: cadence === "weekly" ? reminderDow : null,
      });
      onDone();
    } catch (e: any) {
      setError(e?.message ?? "Couldn't save.");
      setBusy(false);
    }
  }

  const targetLabel = kind === "timer" ? "MINUTES / DAY" : cadence === "daily" ? "TARGET / DAY" : "TIMES / WEEK";
  const showUnit = cadence === "daily" && kind === "count";

  return (
    <div className="flex flex-1 flex-col gap-6">
      <div className="flex items-center gap-3 pt-4">
        <button
          type="button"
          onClick={onCancel}
          aria-label="Back"
          className="elevation-3 flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-ink active:bg-white/15"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
        </button>
        <span className="flex flex-col gap-px">
          <span className="text-[15px] font-semibold">Habits</span>
          <span className="text-[13px] text-muted">{habit ? "Edit habit" : "New habit"}</span>
        </span>
      </div>

      <h1 className="px-1 font-display text-[34px] font-bold leading-[1.05] tracking-[-0.03em]">
        {habit ? "Edit your" : "Build a"}
        <br />
        <span className="text-green">{habit ? "habit" : "new habit"}</span>
      </h1>

      <Step n="01" label="WHAT">
        <div className="elevation-1 flex flex-col gap-2.5 rounded-3xl p-3.5">
          <label>
            <span className="sr-only">Habit name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Habit name, e.g. Take Creatine" className={FIELD} />
          </label>
          <label>
            <span className="sr-only">Short description</span>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short description (optional)"
              className={FIELD}
            />
          </label>
          <div className="flex flex-col gap-2 px-0.5 pb-0.5 pt-1.5">
            <span className="text-xs font-semibold tracking-[0.08em] text-muted">CATEGORY</span>
            <div role="radiogroup" aria-label="Category" className="flex flex-wrap gap-2">
              {HABIT_CATEGORIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={category === c}
                  onClick={() => setCategory(category === c ? "" : c)}
                  className={[
                    "h-10 rounded-full px-4 text-sm transition",
                    category === c ? "bg-green font-semibold text-ink-inverse" : "elevation-2 font-medium text-[#D4D4D4]",
                  ].join(" ")}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
        </div>
      </Step>

      <Step n="02" label="HOW YOU TRACK IT">
        <div className="elevation-1 flex flex-col gap-3.5 rounded-3xl p-3.5">
          <Segmented
            label="TRACK BY"
            value={kind}
            options={KINDS.map((k) => ({ value: k, label: k === "count" ? "Counter" : "Timer" }))}
            onChange={setKind}
          />
          <Segmented
            label="REPEATS"
            value={cadence}
            options={CADENCES.map((c) => ({ value: c, label: c === "daily" ? "Daily" : "Weekly" }))}
            onChange={setCadence}
          />
          <div className={showUnit ? "grid grid-cols-2 gap-2.5" : "flex flex-col"}>
            <label className="flex flex-col gap-2">
              <span className={LABEL}>{targetLabel}</span>
              <input
                value={target}
                onChange={(e) => setTarget(e.target.value.replace(/[^0-9]/g, ""))}
                inputMode="numeric"
                placeholder="10"
                className="elevation-2 h-[60px] w-full rounded-2xl px-4 font-display text-[26px] font-semibold text-ink outline-none placeholder:text-subtle focus:border-green/60"
              />
            </label>
            {showUnit && (
              <label className="flex flex-col gap-2">
                <span className={LABEL}>UNIT</span>
                <input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="g, min, glasses" className={FIELD + " h-[60px]"} />
              </label>
            )}
          </div>
        </div>
      </Step>

      <Step n="03" label="REMINDER · OPTIONAL">
        <div className="elevation-1 flex flex-col gap-3 rounded-[20px] p-3.5">
          <label className="flex h-11 items-center justify-between gap-3 px-1">
            <span className="text-base font-semibold">Reminder time</span>
            <input
              type="time"
              value={reminder}
              onChange={(e) => setReminder(e.target.value)}
              aria-label="Reminder time"
              className="bg-transparent text-right text-sm font-medium text-muted outline-none [color-scheme:dark]"
            />
          </label>
          {cadence === "weekly" && (
            <>
              {/* A weekly habit needs a DAY as well as a time — "Sunday 09:00",
                  not just 09:00, which would fire every day of the week. */}
              <div className="flex gap-1.5">
                {DOW.map((d, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setReminderDow(reminderDow === i ? null : i)}
                    aria-pressed={reminderDow === i}
                    aria-label={DOW_LABELS[i]}
                    className={[
                      "h-10 flex-1 rounded-xl text-xs font-semibold transition",
                      reminderDow === i ? "bg-green text-ink-inverse" : "elevation-2 text-muted",
                    ].join(" ")}
                  >
                    {d}
                  </button>
                ))}
              </div>
              <p className="px-1 text-xs text-muted">
                {reminderDow === null
                  ? "No day picked — the reminder won't fire. Choose one."
                  : `Every ${DOW_LABELS[reminderDow]}`}
              </p>
            </>
          )}
        </div>
      </Step>

      {error && <p className="text-center text-sm text-gold">{error}</p>}

      {/* Room to scroll the last field clear of the action below. */}
      <div aria-hidden className="h-28 shrink-0" />

      {/* Sticky glass action. Sticky, not fixed: see components/StickyBottom.tsx. */}
      <StickyBottom z="z-50" className="pb-7 safe-bottom">
        <button
          type="button"
          disabled={busy}
          onClick={submit}
          className="elevation-3 pointer-events-auto h-[60px] w-full rounded-full bg-green/[0.92] text-base font-semibold text-ink-inverse transition active:scale-[0.98] disabled:opacity-60"
        >
          {busy ? "Saving…" : habit ? "Save changes" : "Create habit"}
        </button>
      </StickyBottom>
    </div>
  );
}
