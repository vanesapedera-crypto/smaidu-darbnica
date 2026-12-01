"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { requireMember } from "@/lib/auth";
import { hostsOf } from "@/lib/bookings";
import { CALENDAR_HOSTS, staffEmailOf } from "@/lib/calendar";
import { pushToAdmin } from "@/lib/push";
import { supabaseAdmin } from "@/lib/supabase-admin";

/**
 * Meitene pati norāda, cik klienta naudas pēc sava pasākuma paņēma pie sevis (sadaļa "Mana alga").
 * Tikai pasākumos, kuros viņa piedalās. Tukšs / 0 — ieraksts tiek izņemts. Vanesai un Kristīnei — paziņojums.
 */
export async function reportMyCash(bookingId: string, form: FormData) {
  const { role, email } = await requireMember();
  const me = staffEmailOf(role, email);
  const myName = CALENDAR_HOSTS.find((h) => h.email === me)?.name;
  const db = supabaseAdmin();
  if (!myName || !db) return;
  const raw = String(form.get("cash") ?? "").replace(",", ".").trim();
  const n = raw ? Number(raw) : 0;
  if (!Number.isFinite(n) || n < 0 || n > 100000) return;
  const amount = Math.round(n * 100) / 100;

  // Vai viņa šajā pasākumā piedalās
  const [{ data: b }, { data: staff }, { data: pay }] = await Promise.all([
    db.from("bookings").select("id, message, company_name, parent_name, event_date").eq("id", bookingId).maybeSingle(),
    db.from("booking_staff").select("status").eq("booking_id", bookingId).eq("email", me).maybeSingle(),
    db.from("payroll").select("role").eq("booking_id", bookingId).eq("person", me).maybeSingle(),
  ]);
  if (!b) return;
  const bk = b as { message: string | null; company_name: string | null; parent_name: string | null; event_date: string | null };
  const inIt =
    (staff && (staff as { status: string }).status !== "nevar") ||
    (pay && (pay as { role: string | null }).role !== "aizvietots") ||
    hostsOf(bk.message).split(/,\s*/).includes(myName);
  if (!inIt) return;

  await db.from("booking_cash").delete().eq("booking_id", bookingId).eq("person", myName);
  if (amount > 0) await db.from("booking_cash").insert({ booking_id: bookingId, person: myName, amount });

  after(async () => {
    const date = bk.event_date ? `${bk.event_date.slice(8, 10)}.${bk.event_date.slice(5, 7)}.` : "";
    await pushToAdmin(db as never, {
      title: "💶 Nauda pie animatores",
      body: `${myName}: ${amount > 0 ? `paņēma ${amount.toFixed(2).replace(".", ",")} €` : "naudu nav paņēmusi"} — ${date} ${bk.company_name || bk.parent_name || ""}`.trim(),
      url: "/admin/algas",
      tag: `cash-${bookingId}-${myName}`,
    }).catch(() => {});
  });
  revalidatePath("/admin/mana-alga");
  revalidatePath("/admin/algas");
}
