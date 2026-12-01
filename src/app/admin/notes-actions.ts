"use server";

import { revalidatePath } from "next/cache";
import { requireMember, type TeamRole } from "@/lib/auth";
import { CALENDAR_HOSTS, staffEmailOf } from "@/lib/calendar";
import { BOSS_EMAIL } from "@/lib/notify";

/** Kā piezīmes autore parādās kalendārā */
function authorName(role: TeamRole, email: string): string {
  if (role === "owner") return "Vanesa";
  if (email.toLowerCase() === BOSS_EMAIL) return "Kristīne";
  return CALENDAR_HOSTS.find((h) => h.email === staffEmailOf(role, email))?.name ?? email.split("@")[0];
}

/** Jauna piezīme datumam (laiks — pēc izvēles). Redz visa komanda. */
export async function addCalendarNote(form: FormData) {
  const { db, role, email } = await requireMember();
  const date = String(form.get("note_date") ?? "").trim();
  const time = String(form.get("note_time") ?? "").trim();
  const text = String(form.get("text") ?? "").trim().slice(0, 1000);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !text) return;
  await db.from("calendar_notes").insert({
    note_date: date,
    note_time: /^\d{2}:\d{2}$/.test(time) ? time : null,
    text,
    author_email: email.toLowerCase(),
    author_name: authorName(role, email),
  });
  revalidatePath("/admin/kalendars");
}

/** Dzēst piezīmi (RLS: autore vai administratore / vadība) */
export async function deleteCalendarNote(id: string) {
  const { db } = await requireMember();
  await db.from("calendar_notes").delete().eq("id", id);
  revalidatePath("/admin/kalendars");
}
