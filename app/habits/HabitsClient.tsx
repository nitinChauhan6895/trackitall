"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { loadHabitsAction, setHabitCount, setHabitArchived } from "@/app/actions";
import { qk } from "@/lib/browserData";
import { refetchUnlessJustFetched, useSeedQuery } from "@/lib/seed";
import { toDateKey } from "@/lib/date";
import {
  applyLog,
  completeCount,
  nextCount,
  habitStreak,
  type Habit,
  type HabitsData,
} from "@/lib/habits";
import TodayView from "./TodayView";
import LoggerView from "./LoggerView";
import DetailView from "./DetailView";
import EditView from "./EditView";

type View =
  | { name: "list" }
  | { name: "logger"; habitId: string }
  | { name: "detail"; habitId: string }
  | { name: "edit"; habitId?: string };

export default function HabitsClient({
  initial,
  fetchedAt,
  todayKey,
}: {
  initial: HabitsData;
  /** When the server fetched `initial` (ms). */
  fetchedAt: number;
  /** The SERVER's date. Seeding state from it keeps the SSR and the first
   *  client render identical; the device's real date is applied on mount. */
  todayKey: string;
}) {
  const queryClient = useQueryClient();
  useSeedQuery(qk.habits(), initial, fetchedAt);
  const { data } = useQuery({
    queryKey: qk.habits(),
    refetchOnMount: refetchUnlessJustFetched,
    // Wrapped: React Query passes a context object (with an AbortSignal) to
    // queryFn, and a server action can't serialise it — the call would throw
    // before reaching the server, so new habits only showed after a reload.
    queryFn: () => loadHabitsAction(),
    initialData: initial,
  });
  const habits = data?.habits ?? [];
  const logs = data?.logs ?? [];

  // "Today" must ultimately come from the device — the server runs in UTC,
  // which is still yesterday for an IST user until 05:30 — but computing it
  // during render would make the server and client disagree and break
  // hydration. Seed from the server, correct after mount.
  const [today, setToday] = useState(todayKey);
  useEffect(() => setToday(toDateKey(new Date())), []);

  const [view, setView] = useState<View>({ name: "list" });
  const [selectedDay, setSelectedDay] = useState(today);
  useEffect(() => setSelectedDay(today), [today]);

  const refresh = () => queryClient.invalidateQueries({ queryKey: qk.habits() });

  /** Optimistically change a habit-day.
   *
   *  mode "done"  -> fill or clear the whole period in one tap (default)
   *  mode "step"  -> +1, for the counter control
   *  a number     -> set exactly (the -/+ stepper) */
  async function bump(habit: Habit, date: string, next?: number | "step") {
    const value =
      typeof next === "number"
        ? next
        : next === "step"
          ? nextCount(habit, logs, date)
          : completeCount(habit, logs, date);

    queryClient.setQueryData<HabitsData>(qk.habits(), (prev) =>
      prev ? { ...prev, logs: applyLog(prev.logs, habit.id, date, value) } : prev,
    );
    try {
      await setHabitCount({ habitId: habit.id, date, count: value });
    } finally {
      refresh();
    }
  }

  const detail = view.name === "detail" ? habits.find((h) => h.id === view.habitId) : null;
  const logging = view.name === "logger" ? habits.find((h) => h.id === view.habitId) : null;

  /** Share a habit's progress through the OS share sheet, clipboard otherwise. */
  async function share(habit: Habit) {
    const streak = habitStreak(habit, logs, today);
    const text = `${habit.icon ?? ""} ${habit.name} — ${streak} ${
      habit.cadence === "daily" ? "day" : "week"
    } streak on TrackItAll`.trim();
    try {
      const nav = navigator as any;
      if (nav?.share) await nav.share({ text });
      else await nav?.clipboard?.writeText(text);
    } catch {
      // User dismissed the sheet — nothing to report.
    }
  }

  if (view.name === "edit") {
    return (
      // A full-screen layer over the tab bar; the form has its own sticky action.
      <main className="fixed inset-0 z-40 mx-auto flex w-full max-w-md flex-col overflow-y-auto bg-page px-4 safe-top">
        <EditView
          habit={view.habitId ? habits.find((h) => h.id === view.habitId) : undefined}
          onDone={() => {
            setView({ name: "list" });
            refresh();
          }}
          onCancel={() => setView({ name: "list" })}
        />
      </main>
    );
  }

  return (
    <main className={`flex flex-1 flex-col px-4 pb-36 safe-top ${view.name === "list" ? "gap-5" : ""}`}>
      {view.name === "list" && (
        <TodayView
          habits={habits}
          logs={logs}
          today={today}
          date={selectedDay}
          onDate={setSelectedDay}
          onOpen={(id) => setView({ name: "logger", habitId: id })}
          onNew={() => setView({ name: "edit" })}
          onToggle={(h, d) => bump(h, d)}
        />
      )}

      {view.name === "logger" && logging && (
        <LoggerView
          habit={logging}
          logs={logs}
          today={today}
          date={selectedDay}
          onBack={() => setView({ name: "list" })}
          onSetCount={(c) => bump(logging, selectedDay, c)}
          onEdit={() => setView({ name: "edit", habitId: logging.id })}
          onShare={() => share(logging)}
          onArchive={async () => {
            await setHabitArchived(logging.id, true);
            setView({ name: "list" });
            refresh();
          }}
          onStats={() => setView({ name: "detail", habitId: logging.id })}
          onDeleted={() => {
            setView({ name: "list" });
            refresh();
          }}
        />
      )}

      {view.name === "detail" && detail && (
        <DetailView
          habit={detail}
          logs={logs}
          today={today}
          onBack={() => setView({ name: "logger", habitId: detail.id })}
          onEdit={() => setView({ name: "edit", habitId: detail.id })}
          onToggle={() => bump(detail, today)}
          onToggleDay={(d) => bump(detail, d)}
          onDeleted={() => {
            setView({ name: "list" });
            refresh();
          }}
        />
      )}

    </main>
  );
}
