"use client";

import { useState } from "react";
import { deleteHabit } from "@/app/actions";
import { formatShortDate } from "@/lib/dateFormat";
import {
  habitColor,
  addDaysKey,
  habitStreak,
  isComplete,
  weekDays,
  type Habit,
  type HabitsData,
} from "@/lib/habits";
import { DOW } from "./shared";


// ---------------- detail ----------------

export default function DetailView({
  habit,
  logs,
  today,
  onBack,
  onEdit,
  onToggle,
  onToggleDay,
  onDeleted,
}: {
  habit: Habit;
  logs: HabitsData["logs"];
  today: string;
  onBack: () => void;
  onEdit: () => void;
  onToggle: () => void;
  /** Toggle any past day straight from the week strip or the calendar. */
  onToggleDay: (date: string) => void;
  onDeleted: () => void;
}) {
  const tone = habitColor(habit.color);
  const streak = habitStreak(habit, logs, today);
  const days = weekDays(today);
  const doneThisWeek = days.filter((d) => d <= today && isComplete(habit, logs, d)).length;
  const elapsed = days.filter((d) => d <= today).length;
  const pct = elapsed === 0 ? 0 : Math.round((doneThisWeek / elapsed) * 100);
  const done = isComplete(habit, logs, today);
  const [confirm, setConfirm] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);

  // Month grid for the history calendar.
  const [y, m] = [Number(today.slice(0, 4)), Number(today.slice(5, 7))];
  const first = `${y}-${String(m).padStart(2, "0")}-01`;
  const daysInMonth = new Date(y, m, 0).getDate();
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7;

  return (
    <>
      <header className="flex items-center justify-between py-4">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="elevation-3 flex h-9 w-9 items-center justify-center rounded-full bg-surface text-xl active:bg-white/10"
        >
          ←
        </button>
        <button
          type="button"
          onClick={onEdit}
          className="rounded-full px-3 py-1.5 text-sm font-semibold text-muted active:bg-white/10"
        >
          Edit
        </button>
      </header>

      <div className="flex flex-col items-center">
        <span
          aria-hidden
          className="flex h-20 w-20 items-center justify-center rounded-3xl text-4xl"
          style={{ backgroundColor: `${tone}1F` }}
        >
          {habit.icon ?? "✅"}
        </span>
        <h1 className="mt-3 text-xl font-bold text-ink">{habit.name}</h1>
        <p className="text-sm capitalize text-muted">{habit.cadence} habit</p>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-2.5">
        <div className="rounded-2xl elevation-1 p-4 text-center">
          <p className="text-xl font-bold text-ink">
            {streak} <span aria-hidden>🔥</span>
          </p>
          <p className="mt-0.5 text-xs text-muted">
            {habit.cadence === "daily" ? "Day" : "Week"} streak
          </p>
        </div>
        <div className="rounded-2xl elevation-1 p-4 text-center">
          <p className="text-xl font-bold text-ink">{pct}%</p>
          <p className="mt-0.5 text-xs text-muted">This week</p>
        </div>
      </div>

      <section className="mt-3 rounded-2xl elevation-1 p-4">
        <p className="text-center text-sm font-semibold text-ink">This Week</p>
        <div className="mt-3 flex justify-between">
          {days.map((d, i) => {
            const ok = isComplete(habit, logs, d);
            const future = d > today;
            return (
              <button
                key={d}
                type="button"
                disabled={future}
                onClick={() => {
                  setPicked(d);
                  onToggleDay(d);
                }}
                aria-label={`${habit.name} on ${d}`}
                aria-pressed={ok}
                className="flex flex-col items-center gap-1.5 disabled:opacity-25"
              >
                <span className="text-[11px] text-muted">{DOW[i]}</span>
                <span
                  className="flex h-7 w-7 items-center justify-center rounded-full text-xs"
                  style={{
                    backgroundColor: ok ? tone : "transparent",
                    border: ok ? "none" : "1px solid rgba(255,255,255,0.15)",
                    color: ok ? "#111111" : "transparent",
                    outline: picked === d ? `2px solid ${tone}` : "none",
                    outlineOffset: "2px",
                  }}
                  aria-hidden
                >
                  ✓
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {(habit.description || habit.reminder_time) && (
        <section className="mt-3 space-y-2">
          <h2 className="text-sm font-semibold text-muted">About this habit</h2>
          {habit.description && (
            <div className="rounded-2xl elevation-1 p-4">
              <p className="text-xs text-muted">Description</p>
              <p className="mt-1 text-sm text-ink">{habit.description}</p>
            </div>
          )}
          {habit.reminder_time && (
            <div className="flex items-center justify-between rounded-2xl elevation-1 p-4">
              <span className="flex items-center gap-2 text-sm text-ink">
                <span aria-hidden>🔔</span> Reminder
              </span>
              <span className="text-sm text-muted">{habit.reminder_time}</span>
            </div>
          )}
        </section>
      )}

      <h2 className="mb-2 mt-5 text-sm font-semibold text-muted">History</h2>
      <section className="rounded-2xl elevation-1 p-4">
        <div className="grid grid-cols-7 gap-y-2 text-center">
          {DOW.map((d, i) => (
            <span key={i} className="text-[11px] text-muted">
              {d}
            </span>
          ))}
          {Array.from({ length: lead }, (_, i) => (
            <span key={`lead-${i}`} aria-hidden />
          ))}
          {Array.from({ length: daysInMonth }, (_, i) => {
            const key = addDaysKey(first, i);
            const ok = isComplete(habit, logs, key);
            const isToday = key === today;
            const future = key > today;
            return (
              <span key={key} className="flex justify-center">
                <button
                  type="button"
                  disabled={future}
                  onClick={() => {
                    setPicked(key);
                    onToggleDay(key);
                  }}
                  aria-label={`${habit.name} on ${key}`}
                  aria-pressed={ok}
                  className="flex h-7 w-7 items-center justify-center rounded-full text-xs active:scale-90"
                  style={{
                    backgroundColor: ok ? tone : "transparent",
                    color: ok ? "#111111" : future ? "#5C5C5C" : "#F2F2F2",
                    border: isToday && !ok ? `1.5px solid ${tone}` : "none",
                    outline: picked === key ? `2px solid ${tone}` : "none",
                    outlineOffset: "1px",
                    fontWeight: ok || isToday ? 700 : 400,
                  }}
                >
                  {i + 1}
                </button>
              </span>
            );
          })}
        </div>
      </section>

      <div className="mt-5 space-y-2.5">
        {picked && picked !== today && (
          <p
            className="rounded-xl px-3 py-2 text-center text-xs"
            style={{ backgroundColor: `${tone}1F`, color: tone }}
          >
            <strong>{formatShortDate(picked)}</strong>{" "}
            {isComplete(habit, logs, picked) ? "marked done" : "cleared"} — tap it
            again to undo
          </p>
        )}
        <button
          type="button"
          onClick={onToggle}
          className={[
            "w-full rounded-2xl px-4 py-3.5 text-base font-bold transition active:scale-[0.98]",
            done ? "border border-white/15 text-ink" : "bg-green text-ink-inverse",
          ].join(" ")}
        >
          {done ? "✓ Done today — tap to undo" : "✓ Mark as Done"}
        </button>
        {confirm ? (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={async () => {
                await deleteHabit(habit.id);
                onDeleted();
              }}
              className="flex-1 rounded-2xl bg-gold px-4 py-3 text-sm font-bold text-ink-inverse active:scale-95"
            >
              Delete habit
            </button>
            <button
              type="button"
              onClick={() => setConfirm(false)}
              className="flex-1 rounded-2xl border border-white/15 px-4 py-3 text-sm font-semibold text-ink active:bg-white/10"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirm(true)}
            className="w-full rounded-2xl border border-white/10 px-4 py-3 text-sm font-semibold text-muted active:bg-white/10"
          >
            Delete habit
          </button>
        )}
      </div>
    </>
  );
}
