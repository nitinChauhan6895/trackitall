// Helpers shared by the server-action modules. Deliberately NOT a "use server"
// file, so none of these are callable from the browser.

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getLocalUser } from "@/lib/supabase/user";

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function requireUser() {
  const supabase = createClient();
  // Local cookie decode — no auth-server round-trip. Every query/insert made
  // with this id is still verified by RLS on the database side.
  const user = getLocalUser();
  if (!user) redirect("/login");
  return { supabase, user };
}

// ---------- helpers ----------

export function numOrNull(v: FormDataEntryValue | null): number | null {
  const s = String(v ?? "").trim();
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
export function cleanInt(v: number | null | undefined): number | null {
  if (v == null || !Number.isFinite(v)) return null;
  return Math.max(0, Math.round(v));
}
export function cleanNum(v: number | null | undefined): number | null {
  if (v == null || !Number.isFinite(v)) return null;
  return Math.max(0, v);
}
