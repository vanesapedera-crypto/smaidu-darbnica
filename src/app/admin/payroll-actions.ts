"use server";

import { revalidatePath } from "next/cache";
import { requireSection } from "@/lib/auth";
import { CALENDAR_HOSTS } from "@/lib/calendar";

/** Atzīme algu rindā: šis cilvēks pasākumā tomēr nepiedalījās (aizvietots ar citu) */
const REPLACED = "aizvietots";

const num = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").replace(",", ".").trim();
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 && n < 100000 ? Math.round(n * 100) / 100 : null;
};

/** Loma: null (animatore) vai "paligs" (slaima, Nerf, SPA / make-up ballītes palīgs) */
const role = (v: FormDataEntryValue | null) => (String(v ?? "") === "paligs" ? "paligs" : null);

/** Viena pasākuma algas: katram dalībniekam alga un ceļa izdevumi; var pievienot ārēju palīgu vai noņemt viņu */
export async function savePayroll(bookingId: string, form: FormData) {
  const { db } = await requireSection("kalendars", true);
  const persons = form.getAll("person").map(String);
  const rows = persons.map((p) => ({
    booking_id: bookingId,
    person: p,
    name: String(form.get(`name__${p}`) ?? p).slice(0, 120),
    // Ja summa sakrīt ar standarta algu — glabā tukšu (seko standarta algai, ja to vēlāk maina)
    pay: ((v) => (v !== null && String(form.get(`std__${p}`) ?? "") !== "" && Math.abs(v - Number(form.get(`std__${p}`))) < 0.005 ? null : v))(num(form.get(`pay__${p}`))),
    travel: num(form.get(`travel__${p}`)), // tikai tam, kurš vada (nedala)
    role: role(form.get(`role__${p}`)),
    updated_at: new Date().toISOString(),
  }));
  const extra = String(form.get("new_name") ?? "").trim().slice(0, 120);
  // Aizvietošana: "Madaras vietā aizbrauca Agija" — Madaru izslēdz, Agija saņem viņas algu un ceļa izdevumus
  for (const p of persons) {
    const swap = String(form.get(`swap__${p}`) ?? "");
    // "Nepiedalījās" — izņem no algām (piem. viņas vietā bija ārējs cilvēks, pievienots ar "+ cits cilvēks")
    if (swap === "__none__") {
      const k = rows.findIndex((r) => r.person === p);
      if (k >= 0) rows[k] = { ...rows[k], pay: null, travel: null, role: REPLACED as never };
      continue;
    }
    const host = CALENDAR_HOSTS.find((h) => h.email === swap);
    if (!host || swap === p) continue;
    const i = rows.findIndex((r) => r.person === p);
    const from = rows[i];
    rows[i] = { ...from, pay: null, travel: null, role: REPLACED as never };
    const j = rows.findIndex((r) => r.person === host.email);
    const moved = { ...from, person: host.email, name: host.name };
    if (j >= 0) rows[j] = moved;
    else rows.push(moved);
  }
  if (extra) rows.push({ booking_id: bookingId, person: `x:${extra}`, name: extra, pay: num(form.get("new_pay")), travel: num(form.get("new_travel")), role: role(form.get("new_role")), updated_at: new Date().toISOString() });
  if (rows.length) {
    const { error } = await db.from("payroll").upsert(rows, { onConflict: "booking_id,person" });
    // Kolonna role vēl nav izveidota (migrācija 20261201100000) — saglabā bez lomas
    if (error && /role/.test(error.message)) await db.from("payroll").upsert(rows.map((x) => ({ ...x, role: undefined })), { onConflict: "booking_id,person" });
  }
  // Klienta nauda, kas palika pie animatorēm (vienai vai sadalīta) — saglabā visu sarakstu no jauna
  const cp = form.getAll("cash_person").map(String);
  const ca = form.getAll("cash_amount");
  if (cp.length) {
    // Meiteņu komentāri saglabājas
    const { data: old } = await db.from("booking_cash").select("*").eq("booking_id", bookingId);
    const notes = new Map(((old ?? []) as { person: string; note?: string | null }[]).map((o) => [o.person, o.note ?? null]));
    const cash = cp
      .map((person, i) => ({ booking_id: bookingId, person: person.trim().slice(0, 120), amount: num(ca[i] ?? null) }))
      .filter((c) => c.person && c.amount)
      .map((c) => (notes.get(c.person) ? { ...c, note: notes.get(c.person) } : c));
    const { error: delErr } = await db.from("booking_cash").delete().eq("booking_id", bookingId);
    if (!delErr && cash.length) await db.from("booking_cash").insert(cash);
  }
  // Vanesas administrēšana (5 €) šim pasākumam: atķeksēts — atzīme "admin:fee" (bez administrēšanas)
  if (form.get("admin_fee_shown") === "1") {
    if (form.get("admin_fee") === "1") await db.from("payroll").delete().eq("booking_id", bookingId).eq("person", "admin:fee");
    else await db.from("payroll").upsert({ booking_id: bookingId, person: "admin:fee", name: "Bez administrēšanas", pay: null, travel: null, updated_at: new Date().toISOString() }, { onConflict: "booking_id,person" });
  }
  const remove = form.getAll("remove").map(String).filter((p) => p.startsWith("x:"));
  if (remove.length) await db.from("payroll").delete().eq("booking_id", bookingId).in("person", remove);
  revalidatePath("/admin/algas");
}

/** Standarta algas (vienam cilvēkam) pēc programmas */
export async function savePayRates(form: FormData) {
  const { db } = await requireSection("kalendars", true);
  const keys = form.getAll("rate_key").map(String);
  const rows = keys.map((k) => ({ key: k, title: String(form.get(`rate_title__${k}`) ?? k).slice(0, 200), amount: num(form.get(`rate__${k}`)), updated_at: new Date().toISOString() }));
  if (rows.length) await db.from("pay_rates").upsert(rows, { onConflict: "key" });
  revalidatePath("/admin/algas");
}

/**
 * Transports pasākumam: kurš brauc ar savu mašīnu un cik ceļa izdevumi viņam pienākas.
 * Saglabā visu sarakstu no jauna (tukšas rindas izmet). Parasti viena mašīna; lieliem pasākumiem — vairākas.
 */
export async function saveCars(bookingId: string, form: FormData) {
  const { db } = await requireSection("kalendars", true);
  const drivers = form.getAll("car_driver").map(String);
  const others = form.getAll("car_other").map(String);
  const amounts = form.getAll("car_amount");
  const notes = form.getAll("car_note").map(String);
  const { CALENDAR_HOSTS } = await import("@/lib/calendar");
  const rows = drivers
    .map((d, i) => {
      const other = (others[i] ?? "").trim().slice(0, 120);
      const host = CALENDAR_HOSTS.find((h) => h.email === d);
      const driver = host ? host.email : other ? `x:${other}` : "";
      const name = host ? host.name : other;
      return driver ? { booking_id: bookingId, driver, driver_name: name, amount: num(amounts[i] ?? null), note: (notes[i] ?? "").trim().slice(0, 200) || null } : null;
    })
    .filter((r): r is NonNullable<typeof r> => Boolean(r));
  const { error } = await db.from("booking_cars").delete().eq("booking_id", bookingId);
  if (!error && rows.length) await db.from("booking_cars").insert(rows);
  revalidatePath("/admin/algas");
  revalidatePath("/admin/kalendars");
}

/** Piemaksas par mēnesi pa cilvēkiem (ievada priekšniecība); tukšs / 0 — piemaksu izņem */
export async function saveMonthBonuses(month: string, form: FormData) {
  const { db } = await requireSection("kalendars", true);
  if (!/^\d{4}-\d{2}$/.test(month)) return;
  const persons = form.getAll("person").map(String);
  const newName = String(form.get("new_person") ?? "").trim().slice(0, 120);
  const entries = persons.map((p) => ({ person: p, amount: num(form.get(`bonus__${p}`)), note: String(form.get(`note__${p}`) ?? "").trim().slice(0, 300) || null }));
  if (newName) entries.push({ person: newName, amount: num(form.get("new_bonus")), note: null });
  const keep = entries.filter((e) => e.amount);
  const drop = entries.filter((e) => !e.amount).map((e) => e.person);
  if (keep.length) await db.from("payroll_bonuses").upsert(keep.map((e) => ({ month, ...e, updated_at: new Date().toISOString() })), { onConflict: "month,person" });
  if (drop.length) await db.from("payroll_bonuses").delete().eq("month", month).in("person", drop);

  // Izmaksas: cik izmaksāts; atlikums (kopā + no iepriekšējā mēneša − izmaksāts) pāriet uz nākamo mēnesi
  const pays = persons
    .filter((p) => form.get(`paid__${p}`) !== null)
    .map((p) => {
      const carryIn = Number(form.get(`carry__${p}`) ?? 0) || 0;
      // Ja piemaksa šajā pašā reizē mainīta — summu izmaksai pārrēķina ar jauno piemaksu
      const bonusOld = Number(form.get(`extra__${p}`) ?? 0) || 0;
      const bonusNew = num(form.get(`bonus__${p}`)) ?? 0;
      const due = Math.round(((Number(form.get(`due__${p}`) ?? 0) || 0) - bonusOld + bonusNew) * 100) / 100;
      const typed = num(form.get(`paid__${p}`));
      const all = form.get(`all__${p}`) === "1";
      return { p, due, carryIn, typed, all };
    })
    .filter((x) => x.typed !== null || x.all);
  if (pays.length) {
    const rowsP = pays.map((x) => {
      const paid = x.all ? x.due : (x.typed ?? 0);
      return { month, person: x.p, paid, carry_in: x.carryIn, balance: Math.round((x.due - paid) * 100) / 100, updated_at: new Date().toISOString() };
    });
    await db.from("payroll_payments").upsert(rowsP, { onConflict: "month,person" });
  }
  revalidatePath("/admin/algas");
  revalidatePath("/admin/mana-alga");
}

const MONTH_NAMES = ["janvāri", "februāri", "martu", "aprīli", "maiju", "jūniju", "jūliju", "augustu", "septembri", "oktobri", "novembri", "decembri"];

/**
 * Poga "Sūtīt algas": no šī brīža meitenes sadaļā "Mana alga" redz šī mēneša algu,
 * un katrai, kurai šomēnes ir alga, aiziet paziņojums telefonā un e-pastā.
 */
export async function releasePayroll(month: string, form: FormData) {
  const { db, email } = await requireSection("kalendars", true);
  if (!/^\d{4}-\d{2}$/.test(month)) return;
  const { error } = await db.from("payroll_releases").upsert({ month, released_at: new Date().toISOString(), released_by: email }, { onConflict: "month" });
  if (error) return;
  const names = new Set(form.getAll("notify_name").map(String));
  const people = CALENDAR_HOSTS.filter((h) => names.has(h.name));
  const monthLabel = `${MONTH_NAMES[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
  const { pushToEmails } = await import("@/lib/push");
  const { notifyPayrollReady } = await import("@/lib/notify");
  await Promise.allSettled(
    people.flatMap((h) => [
      pushToEmails(db, [h.email], { title: "Alga ir klāt 💶", body: `Alga par ${monthLabel} — skaties sadaļā “Mana alga”`, url: `/admin/mana-alga?m=${month}`, tag: `alga-${month}` }),
      notifyPayrollReady({ to: h.email, name: h.name, monthLabel, month }),
    ]),
  );
  revalidatePath("/admin/algas");
  revalidatePath("/admin/mana-alga");
}

/** Atcelt nosūtīšanu — meitenes šī mēneša algu atkal neredz (paziņojumus atpakaļ nevar paņemt) */
export async function unreleasePayroll(month: string) {
  const { db } = await requireSection("kalendars", true);
  if (!/^\d{4}-\d{2}$/.test(month)) return;
  await db.from("payroll_releases").delete().eq("month", month);
  revalidatePath("/admin/algas");
  revalidatePath("/admin/mana-alga");
}
