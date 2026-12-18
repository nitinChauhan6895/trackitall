"use client";

import { useState } from "react";
import { formatShortDate } from "@/lib/dateFormat";
import {
  progressParts,
  progressRatio,
  isComplete,
  isDueOn,
  weekDays,
  type Habit,
  type HabitsData,
} from "@/lib/habits";
import { DOW } from "./shared";

// ---------------- today list ----------------

const WEEKDAY_LONG = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const MONTH_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** "Friday, 6 November" — locale-free so SSR and client agree. */
function longDate(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  const dow = (new Date(y, m - 1, d).getDay() + 6) % 7;
  return `${WEEKDAY_LONG[dow]}, ${d} ${MONTH_LONG[m - 1]}`;
}

// The list is date-aware: the week strip picks the day everything below acts
// on, which folds the old separate "daily" screen into one screen and makes
// back-dating the same gesture as logging today.
export default function TodayView({
  habits,
  logs,
  today,
  date,
  onDate,
  onOpen,
  onNew,
  onToggle,
}: {
  habits: Habit[];
  logs: HabitsData["logs"];
  today: string;
  date: string;
  onDate: (d: string) => void;
  onOpen: (id: string) => void;
  onNew: () => void;
  onToggle: (h: Habit, date: string) => void;
}) {
  const [cat, setCat] = useState<string>("All");

  const categories = [
    "All",
    ...Array.from(new Set(habits.map((h) => h.category).filter(Boolean) as string[])),
  ];
  const shown = habits.filter((h) => cat === "All" || h.category === cat);
  const due = shown.filter((h) => isDueOn(h, date));
  const doneCount = due.filter((h) => isComplete(h, logs, date)).length;
  const allDone = due.length > 0 && doneCount === due.length;
  const days = weekDays(date);
  const isPast = date !== today;

  return (
    <>
      <header className="flex items-center justify-between gap-3 px-1 pt-5">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="font-display text-[30px] font-bold leading-tight tracking-[-0.02em]">Habits</h1>
          <p className="text-sm text-muted">
            {longDate(date)}
            {isPast && (
              <>
                {" · "}
                <button type="button" onClick={() => onDate(today)} className="font-semibold text-green active:opacity-70">
                  Back to today
                </button>
              </>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={onNew}
          className="elevation-3 h-11 shrink-0 rounded-full bg-white/[0.08] px-[18px] text-sm font-semibold text-green active:bg-white/15"
        >
          New habit
        </button>
      </header>

      {habits.length === 0 ? (
        <EmptyState onNew={onNew} />
      ) : (
        <>
          {/* Hero: the selected day's due habits, then the week. */}
          <section className="elevation-1 flex flex-col gap-[18px] rounded-[28px] px-5 pb-5 pt-[22px]">
            <div className="flex items-end justify-between gap-3">
              <div className="flex flex-col gap-0.5">
                <span className="text-xs font-semibold tracking-[0.08em] text-muted">
                  {isPast ? `DUE ${formatShortDate(date).toUpperCase()}` : "DUE TODAY"}
                </span>
                <span className="font-display text-[56px] font-bold leading-[1.05] tracking-[-0.03em]">
                  {doneCount}
                  <span className="text-2xl text-subtle"> / {due.length}</span>
                </span>
                <span className="text-[15px] text-[#D4D4D4]">
                  {due.length === 0
                    ? "Nothing scheduled"
                    : allDone
                      ? "done — nice work"
                      : `done · ${due.length - doneCount} to go`}
                </span>
              </div>
              {allDone && (
                <span className="rounded-lg bg-green px-[9px] py-[5px] text-xs font-bold tracking-[0.06em] text-ink-inverse">
                  ALL DONE
                </span>
              )}
            </div>
            <div className="h-2 rounded-full bg-[#2C2C2C]">
              {doneCount > 0 && (
                <div className="h-2 rounded-full bg-green" style={{ width: `${(doneCount / Math.max(1, due.length)) * 100}%` }} />
              )}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {days.map((d, i) => {
                const sel = d === date;
                const future = d > today;
                const dueThatDay = habits.filter((h) => isDueOn(h, d));
                const complete = dueThatDay.length > 0 && dueThatDay.every((h) => isComplete(h, logs, d));
                return (
                  <button
                    key={d}
                    type="button"
                    disabled={future}
                    onClick={() => onDate(d)}
                    aria-label={`Show ${longDate(d)}`}
                    aria-pressed={sel}
                    className="flex flex-col items-center gap-1.5"
                  >
                    <span className={`text-[11px] ${sel ? "font-semibold text-green" : "text-subtle"}`}>{DOW[i]}</span>
                    <span
                      className={[
                        "box-border flex h-9 w-9 items-center justify-center rounded-full text-sm",
                        complete
                          ? "bg-green font-semibold text-ink-inverse"
                          : future
                            ? "border border-dashed border-[#3A3A3A] text-subtle"
                            : sel
                              ? "font-semibold text-ink"
                              : "bg-surface-2 text-muted",
                        sel ? (complete ? "ring-2 ring-green ring-offset-2 ring-offset-surface" : "border-2 border-green") : "",
                      ].join(" ")}
                    >
                      {Number(d.slice(8, 10))}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {categories.length > 1 && (
            <div role="tablist" aria-label="Category" className="flex gap-2 overflow-x-auto pb-1">
              {categories.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="tab"
                  aria-selected={cat === c}
                  onClick={() => setCat(c)}
                  className={[
                    "h-10 shrink-0 rounded-full px-[18px] text-sm transition",
                    cat === c ? "bg-ink font-semibold text-ink-inverse" : "elevation-1 font-medium text-[#D4D4D4]",
                  ].join(" ")}
                >
                  {c}
                </button>
              ))}
            </div>
          )}

          {/* Due on the selected day: every daily habit, plus weekly habits
              whose chosen weekday is this one. */}
          <section className="flex flex-col gap-3">
            <SectionHeader title={isPast ? `Due ${formatShortDate(date)}` : "Due today"} count={due.length} />
            {due.length === 0 ? (
              <p className="rounded-3xl border border-dashed border-white/15 px-4 py-6 text-center text-sm text-muted">
                Nothing scheduled for this day.
              </p>
            ) : (
              <div className="elevation-1 flex flex-col rounded-3xl">
                {due.map((h) => (
                  <HabitRow key={h.id} habit={h} logs={logs} date={date} onOpen={() => onOpen(h.id)} onToggle={() => onToggle(h, date)} />
                ))}
              </div>
            )}
          </section>

          {/* Everything, so weekly habits stay reachable on their off-days. */}
          <section className="flex flex-col gap-3">
            <SectionHeader title="All habits" count={shown.length} />
            <div className="elevation-1 flex flex-col rounded-3xl">
              {shown.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => onOpen(h.id)}
                  className="flex min-h-14 items-center justify-between gap-3 border-b border-surface-2 px-[18px] text-left last:border-0 active:bg-white/[0.04]"
                >
                  <span className="truncate text-base font-semibold">{h.name}</span>
                  <span className="shrink-0 text-[13px] text-muted">{progressText(h, logs, date)}</span>
                </button>
              ))}
            </div>
          </section>
        </>
      )}
    </>
  );
}

function SectionHeader({ title, count }: { title: string; count: number }) {
  return (
    <div className="flex items-baseline justify-between px-1">
      <h2 className="font-display text-xl font-semibold">{title}</h2>
      <span className="text-sm text-muted">{count}</span>
    </div>
  );
}

// "10 / 10 g", "4 / 10 min"
function progressText(habit: Habit, logs: HabitsData["logs"], date: string): string {
  const { current, target, unit } = progressParts(habit, logs, date);
  return `${current} / ${target}${unit ? ` ${unit}` : ""}`;
}

/** A due habit: name, progress and bar; the pill completes or undoes the day. */
function HabitRow({
  habit,
  logs,
  date,
  onOpen,
  onToggle,
}: {
  habit: Habit;
  logs: HabitsData["logs"];
  date: string;
  onOpen: () => void;
  onToggle: () => void;
}) {
  const ratio = progressRatio(habit, logs, date);
  const done = isComplete(habit, logs, date);
  const { current, target, unit } = progressParts(habit, logs, date);

  return (
    <div className="flex items-center gap-3.5 border-b border-surface-2 px-[18px] py-4 last:border-0">
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 flex-col gap-2 text-left">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate text-base font-semibold">{habit.name}</span>
          <span className="shrink-0 text-[13px] text-muted">
            <span className={`font-semibold ${current > 0 ? "text-green" : "text-ink"}`}>{current}</span> / {target}
            {unit ? ` ${unit}` : ""}
          </span>
        </span>
        <span className="block h-1.5 rounded-full bg-[#2C2C2C]">
          {ratio > 0 && (
            <span className="block h-1.5 rounded-full bg-green transition-[width] duration-300" style={{ width: `${ratio * 100}%` }} />
          )}
        </span>
      </button>
      <button
        type="button"
        onClick={onToggle}
        aria-label={done ? `Undo ${habit.name}` : `Complete ${habit.name}`}
        aria-pressed={done}
        className={[
          "h-9 shrink-0 rounded-full px-3.5 text-[13px] font-semibold transition active:scale-95",
          done ? "bg-green text-ink-inverse" : "elevation-2 text-green",
        ].join(" ")}
      >
        Done
      </button>
    </div>
  );
}

function EmptyState({ onNew }: { onNew: () => void }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-[28px] border border-dashed border-white/15 px-5 py-10 text-center">
      <p className="font-display text-lg font-semibold text-ink">No habits yet</p>
      <p className="text-sm text-muted">Track the small things — creatine, water, stretching — and build streaks.</p>
      <button type="button" onClick={onNew} className="mt-3 h-11 rounded-full bg-green px-5 text-sm font-semibold text-ink-inverse active:scale-95">
        Add your first habit
      </button>
    </div>
  );
}
