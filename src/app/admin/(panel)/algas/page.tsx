import Link from "next/link";
import { Fragment } from "react";
import { cn } from "@/lib/utils";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { requireSection } from "@/lib/auth";
import { atStudio, editableMessage, hostsOf, othersOf, type Booking } from "@/lib/bookings";
import { CALENDAR_HOSTS, CALENDAR_VENUE } from "@/lib/calendar";
import { getServices } from "@/lib/content/queries";
import { timeLabel } from "@/lib/dates";
import PageHeader from "@/components/admin/PageHeader";
import MigrationNotice from "@/components/admin/team/MigrationNotice";
import SubmitOnce from "@/components/admin/SubmitOnce";
import { adminInput, adminSecondary } from "@/components/admin/styles";
import { missingTable } from "@/lib/team/files";
import { releasePayroll, saveMonthBonuses, savePayRates, savePayroll, unreleasePayroll } from "@/app/admin/payroll-actions";
import type { Car } from "@/components/admin/CarsForm";
import { ADMIN_FEE, ADMIN_MONTHLY, CLEANING_FEE, PHONE_MONTHLY, HELPER_RATES, bonusesFor, helperDefault, helperNeeded, helperPay, workshopsIn } from "@/lib/payroll";

export const metadata = { title: "Algas" };

const MONTHS = ["janvāris", "februāris", "marts", "aprīlis", "maijs", "jūnijs", "jūlijs", "augusts", "septembris", "oktobris", "novembris", "decembris"];
const eur = (n: number) => `${n.toLocaleString("lv-LV", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
const val = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n).replace(".", ","));

type PayRow = { booking_id: string; person: string; name: string; pay: number | null; travel: number | null; role?: string | null };
/** Loma pasākumā — palīgiem sava standarta alga */
const ROLES: { key: string; title: string }[] = [
  { key: "", title: "Animatore" },
  { key: "paligs", title: "Palīgs" },
];
type Rate = { key: string; title: string; amount: number | null };
type Staff = { booking_id: string; email: string; name: string; status: string };

/**
 * Algas pa mēnešiem (tikai administratore un Kristīne): katrs apstiprinātais pasākums, kas tajā piedalījās,
 * alga (no standarta cenas vai ar roku), ceļa izdevumi (tikai vadītājam) un piemaksas (src/lib/payroll.ts:
 * 5 € Vanesai par privātpersonu izklaides programmām, 20 € Keitai par grīdu tīrīšanu telpu nomā).
 * Augšā — kopsavilkums pa cilvēkiem.
 */
/** Pirmais mēnesis, kura algas skaita panelī (iepriekšējiem — tikai ievadītais atlikums, piem. oktobris) */
const PAYROLL_START = "2026-11";
const nextMonth = (mm: string) => {
  const d = new Date(`${mm}-01T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + 1);
  return d.toISOString().slice(0, 7);
};

export default async function PayrollPage({ searchParams }: { searchParams: Promise<{ m?: string; kas?: string }> }) {
  const { db } = await requireSection("kalendars", true);
  const { m, kas } = await searchParams;
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Riga" });
  const month = m && /^\d{4}-\d{2}$/.test(m) ? m : today.slice(0, 7);
  const first = new Date(`${month}-01T12:00:00Z`);
  const shift = (n: number) => {
    const d = new Date(first);
    d.setUTCMonth(d.getUTCMonth() + n);
    return d.toISOString().slice(0, 7);
  };
  const end = `${shift(1)}-01`;

  // Kopīgie dati (visiem mēnešiem)
  const [payRes, rateRes, { data: staffData }, privateS, businessS, carsRes, cashRes, allPayRes, { data: rangeData }, rangeBonusRes, releaseRes] = await Promise.all([
    db.from("payroll").select("*"),
    db.from("pay_rates").select("key, title, amount"),
    db.from("booking_staff").select("booking_id, email, name, status"),
    getServices("private"),
    getServices("business"),
    db.from("booking_cars").select("booking_id, driver, driver_name, amount, note").order("created_at"),
    // Klienta nauda, kas pēc pasākuma palika pie animatores (var sadalīt uz vairākām)
    db.from("booking_cash").select("*"),
    // Izmaksas visos mēnešos (atlikums pāriet uz nākamo mēnesi)
    db.from("payroll_payments").select("person, month, paid, carry_in, balance").lte("month", month).order("month"),
    // Pasākumi no sistēmas sākuma līdz šī mēneša beigām — lai neizmaksātā alga pārietu automātiski
    db.from("bookings").select("*").eq("status", "Apstiprināta").gte("event_date", `${month < PAYROLL_START ? month : PAYROLL_START}-01`).lt("event_date", end).order("event_date").order("event_time"),
    db.from("payroll_bonuses").select("month, person, amount, note").gte("month", month < PAYROLL_START ? month : PAYROLL_START).lte("month", month),
    // Vai šī mēneša algas jau nosūtītas meitenēm (redzamas sadaļā "Mana alga")
    db.from("payroll_releases").select("released_at").eq("month", month).maybeSingle(),
  ]);
  if (missingTable(payRes.error) || missingTable(rateRes.error)) return <MigrationNotice title="Algas" file="20261124090000_payroll.sql" />;
  const allCash = (missingTable(cashRes.error) ? [] : (cashRes.data ?? [])) as { booking_id: string; person: string; amount: number | null; note?: string | null }[];
  type Paid = { person: string; month: string; paid: number | null; carry_in: number | null; balance: number | null };
  const allPayments = (missingTable(allPayRes.error) ? [] : (allPayRes.data ?? [])) as Paid[];
  const paidNow = new Map(allPayments.filter((r) => r.month === month).map((r) => [r.person, r]));
  const allBonuses = (missingTable(rangeBonusRes.error) ? [] : (rangeBonusRes.data ?? [])) as { month: string; person: string; amount: number | null; note: string | null }[];
  const monthBonus = new Map(allBonuses.filter((r) => r.month === month).map((r) => [r.person, r]));
  const allBookings = (rangeData ?? []) as Booking[];
  const bookings = allBookings.filter((b) => (b.event_date ?? "").startsWith(month));

  const saved = (payRes.data ?? []) as PayRow[];
  const rates = new Map(((rateRes.data ?? []) as Rate[]).map((r) => [r.key, r]));
  const staff = (staffData ?? []) as Staff[];
  const allCars = (missingTable(carsRes.error) ? [] : (carsRes.data ?? [])) as (Car & { booking_id: string })[];
  const privateSlugs = new Set(privateS.map((s) => s.slug));
  const titles = new Map([...privateS, ...businessS].map((s) => [s.slug, s.title]));

  // Standarta cenu saraksts: visas izklaides programmas + telpu noma + uzņēmumu pasākums + pārējie
  const rateKeys: { key: string; title: string }[] = [
    ...privateS.map((s) => ({ key: s.slug, title: s.title })),
    { key: "telpu-noma", title: "Telpu noma (bez programmas)" },
    { key: "uznemums", title: "Uzņēmumu / iestāžu pasākums" },
    { key: "default", title: "Pārējie pasākumi" },
    ...HELPER_RATES.map((h) => ({ key: h.key, title: h.title })),
  ];
  const rateFor = (b: Booking, role = "") => {
    if (role === "paligs") return helperPay(b.program || b.service_slug, (k) => rates.get(k)?.amount);
    const slug = b.program || b.service_slug || "";
    const r = (slug && rates.get(slug)) || (b.inquiry_type === "business" ? rates.get("uznemums") : atStudio(b.location) ? rates.get("telpu-noma") : undefined) || rates.get("default");
    return r?.amount ?? null;
  };

  // Katram pasākumam — dalībnieki ar algu un ceļa izdevumiem (saglabātais vai noklusējums)
  const eventOf = (b: Booking) => {
    const mine = staff.filter((s) => s.booking_id === b.id && s.status !== "nevar");
    let people: { person: string; name: string }[] = mine.map((s) => ({ person: s.email.toLowerCase(), name: s.name }));
    if (!people.length) {
      const names = hostsOf(b.message).split(/,\s*/).filter(Boolean);
      people = CALENDAR_HOSTS.filter((h) => names.includes(h.name)).map((h) => ({ person: h.email, name: h.name }));
    }
    // Keita telpu nomā — nav animatore: viņai tikai piemaksa par telpu tīrīšanu (zemāk), algu sarakstā neparādās
    // Vanesas 5 € administrēšana — var izslēgt konkrētam pasākumam (piem. lielie Ziemassvētku pasākumi neiet caur viņu)
    const adminOff = saved.some((r) => r.booking_id === b.id && r.person === "admin:fee");
    const adminPossible = bonusesFor(b, privateSlugs).some((x) => x.label === "administrēšana");
    const bonuses = bonusesFor(b, privateSlugs).filter((x) => !(adminOff && x.label === "administrēšana"));
    if (bonuses.some((x) => x.label === "telpu tīrīšana")) people = people.filter((p) => !CALENDAR_VENUE.includes(p.person));
    // Aizvietotie (role "aizvietots") — algu sarakstā vairs nav; viņu vietā ielikts cits (saglabāta rinda)
    const replaced = new Set(saved.filter((r) => r.booking_id === b.id && r.role === "aizvietots").map((r) => r.person));
    people = people.filter((p) => !replaced.has(p.person));
    const extras = saved.filter((r) => r.booking_id === b.id && r.role !== "aizvietots" && !r.person.startsWith("admin:") && (r.person.startsWith("x:") || !people.some((p) => p.person === r.person))).map((r) => ({ person: r.person, name: r.name }));
    // "Citi cilvēki" no rezervācijas (piem. Ramona) — arī algu sarakstā
    const others = othersOf(b.message).split(/,\s*/).filter(Boolean).map((n) => ({ person: `x:${n}`, name: n }));
    extras.push(...others);
    const cars = allCars.filter((c) => c.booking_id === b.id);
    // Vadītājs, kurš nav sarakstā (piem. ārējs šoferis) — arī algu sarakstā (ceļa izdevumi viņam)
    const drivers = cars.map((c) => ({ person: c.driver, name: c.driver_name }));
    for (const x of [...extras, ...drivers]) if (!people.some((p) => p.person === x.person)) people.push(x);
    // Keita telpu nomā — tikai telpu tīrīšana (augšā), algu tabulā neparādās (arī ja agrāk saglabāta)
    if (bonuses.some((x) => x.label === "telpu tīrīšana")) people = people.filter((p) => !CALENDAR_VENUE.includes(p.person) || cars.some((c) => c.driver === p.person));
    const rows = people.map((p) => {
      const s = saved.find((r) => r.booking_id === b.id && r.person === p.person);
      // Ceļa izdevumi — nekad nedala: tikai tam, kurš vada (iepriekš norādīts rezervācijas "Transports"), var labot
      const fromCars = cars.filter((c) => c.driver === p.person).reduce((t, c) => t + Number(c.amount ?? 0), 0);
      const travel = s && s.travel !== null ? Number(s.travel) : fromCars || null;
      const role = s?.role ?? "";
      const std = rateFor(b, role);
      // Alga: ievadītā; tukša — standarta alga pēc lomas
      return { ...p, role, std, ownPay: s?.pay ?? null, pay: s?.pay ?? std, travel, savedRow: Boolean(s) };
    });
    const slug = b.program || b.service_slug || "";
    const title = b.inquiry_type === "business" ? b.company_name || titles.get(slug) || "Pasākums" : [atStudio(b.location) && "Telpu noma", titles.get(slug)].filter(Boolean).join(" + ") || "Pasākums";
    const who = b.inquiry_type === "business" ? "" : b.parent_name || "";
    const cash = allCash.filter((c) => c.booking_id === b.id);
    return { b, title, who, rows, cars, bonuses, cash, adminOff, adminPossible };
  };
  const events = bookings.map(eventOf);

  // Kopsavilkums pa cilvēkiem (viena mēneša; bez iepriekšējā atlikuma)
  type Total = { name: string; events: number; pay: number; travel: number; admin: number; extra: number; note: string; cash: number };
  const totalsOf = (evs: ReturnType<typeof eventOf>[], bonusRows: { person: string; amount: number | null; note: string | null }[]) => {
    const totals = new Map<string, Total>();
    const get = (name: string): Total => totals.get(name) ?? { name, events: 0, pay: 0, travel: 0, admin: 0, extra: 0, note: "", cash: 0 };
    for (const e of evs) {
      for (const r of e.rows) {
        const t = get(r.name);
        t.events += 1;
        t.pay += Number(r.pay ?? 0);
        t.travel += Number(r.travel ?? 0);
        totals.set(r.name, t);
      }
      for (const x of e.bonuses) {
        const t = get(x.name);
        if (!e.rows.some((r) => r.name === x.name)) t.events += 1;
        // Automātiskās piemaksas (administrēšana, telpu tīrīšana) — daļa no algas
        t.pay += x.amount;
        totals.set(x.name, t);
      }
      // Klienta nauda, kas palika pie cilvēka — atskaita no izmaksas
      for (const c of e.cash) {
        const t = get(c.person);
        t.cash += Number(c.amount ?? 0);
        totals.set(c.person, t);
      }
    }
    // Vanesai — administrēšanas maksa un LMT mēnesī
    {
      const t = get("Vanesa");
      t.pay += ADMIN_MONTHLY + PHONE_MONTHLY;
      totals.set("Vanesa", t);
    }
    for (const r of bonusRows) {
      const t = get(r.person);
      t.extra = Number(r.amount ?? 0);
      t.note = r.note ?? "";
      totals.set(r.person, t);
    }
    return totals;
  };
  const all = (t: Total) => t.pay + t.travel + t.admin + t.extra;

  // Neizmaksātais no iepriekšējiem mēnešiem: saglabātais atlikums; ja mēnesī izmaksa nav ievadīta — visa tā mēneša summa pāriet tālāk
  const carry = new Map<string, number>();
  for (const r of allPayments.filter((x) => x.month < PAYROLL_START)) carry.set(r.person, Number(r.balance ?? 0));
  for (let mm = PAYROLL_START; mm < month; mm = nextMonth(mm)) {
    const evs = allBookings.filter((b) => (b.event_date ?? "").startsWith(mm)).map(eventOf);
    const tm = totalsOf(evs, allBonuses.filter((r) => r.month === mm));
    const names = new Set([...tm.keys(), ...carry.keys(), ...allPayments.filter((x) => x.month === mm).map((x) => x.person)]);
    for (const name of names) {
      const rec = allPayments.find((x) => x.month === mm && x.person === name);
      if (rec) carry.set(name, Number(rec.balance ?? 0));
      else {
        const t = tm.get(name);
        carry.set(name, Math.round(((carry.get(name) ?? 0) + (t ? all(t) - t.cash : 0)) * 100) / 100);
      }
    }
  }

  const totals = totalsOf(events, [...monthBonus.values()]);
  const get = (name: string): Total => totals.get(name) ?? { name, events: 0, pay: 0, travel: 0, admin: 0, extra: 0, note: "", cash: 0 };
  // Arī tie, kam palicis neizmaksāts atlikums, bet šomēnes pasākumu nav
  for (const [name, c] of carry) if (Math.abs(c) > 0.004 && !totals.has(name)) totals.set(name, get(name));
  const carryOf = (name: string) => carry.get(name) ?? 0;
  const dueOf = (t: Total) => Math.round((all(t) + carryOf(t.name) - t.cash) * 100) / 100;
  const summary = [...totals.values()].sort((a, b) => all(b) - all(a));
  const sum = summary.reduce((s, t) => s + all(t), 0);
  const adminCount = events.filter((e) => e.bonuses.some((x) => x.label === "administrēšana")).length;
  const cleanCount = events.filter((e) => e.bonuses.some((x) => x.label === "telpu tīrīšana")).length;
  const missing = events.reduce((n, e) => n + e.rows.filter((r) => r.pay === null).length, 0);

  return (
    <>
      <PageHeader title="Algas" description="Pasākumi pa mēnešiem: kas piedalījās, alga un ceļa izdevumi. Redz tikai administratore un Kristīne." />

      <div className="mt-6 flex items-center justify-between gap-3">
        <Link href={`/admin/algas?m=${shift(-1)}`} className={adminSecondary} aria-label="Iepriekšējais mēnesis">
          <ChevronLeft className="size-4" aria-hidden />
        </Link>
        <h2 className="text-lg font-extrabold capitalize">
          {MONTHS[first.getUTCMonth()]} {first.getUTCFullYear()}
        </h2>
        <Link href={`/admin/algas?m=${shift(1)}`} className={adminSecondary} aria-label="Nākamais mēnesis">
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      </div>

      {/* Kopsavilkums */}
      <section className="mt-6 rounded-2xl bg-white p-4 ring-1 ring-line sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-extrabold">Kopā par mēnesi</h3>
          {missingTable(releaseRes.error) ? (
            <p className="text-xs text-ink-soft">Lai algas meitenēm rādītu tikai pēc nosūtīšanas — Supabase jāpalaiž 20261202090000_payroll_release.sql</p>
          ) : releaseRes.data ? (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="rounded-full bg-emerald-50 px-3 py-1.5 font-bold text-emerald-700 ring-1 ring-emerald-200">
                ✓ Algas nosūtītas {new Date((releaseRes.data as { released_at: string }).released_at).toLocaleDateString("lv-LV", { timeZone: "Europe/Riga" })} — meitenes tās redz
              </span>
              <form action={unreleasePayroll.bind(null, month)}>
                <SubmitOnce className="text-xs font-semibold text-ink-soft underline underline-offset-4 hover:text-ink">Paslēpt meitenēm</SubmitOnce>
              </form>
            </div>
          ) : (
            summary.length > 0 && (
              <form action={releasePayroll.bind(null, month)} className="flex flex-wrap items-center gap-2">
                {summary
                  .filter((t) => CALENDAR_HOSTS.some((h) => h.name === t.name))
                  .map((t) => (
                    <input key={t.name} type="hidden" name="notify_name" value={t.name} />
                  ))}
                <span className="text-xs text-ink-soft">Meitenes šī mēneša algu vēl neredz</span>
                <SubmitOnce pendingText="Sūta…" className="inline-flex items-center gap-2 rounded-full bg-ink px-4 py-2 text-sm font-extrabold text-white hover:bg-black">💶 Sūtīt algas</SubmitOnce>
              </form>
            )
          )}
        </div>
        {summary.length === 0 ? (
          <p className="mt-2 text-sm text-ink-soft">Šajā mēnesī apstiprinātu pasākumu ar dalībniekiem nav.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <form action={saveMonthBonuses.bind(null, month)}>
            <table className="w-full min-w-[1150px] text-sm">
              <thead>
                <tr className="text-left text-ink-soft">
                  <th className="pb-2 font-semibold">Kas</th>
                  <th className="pb-2 font-semibold">Pasākumi</th>
                  <th className="pb-2 text-right font-semibold">Alga</th>
                  <th className="pb-2 text-right font-semibold">Ceļa izdevumi</th>
                  <th className="pb-2 pl-3 font-semibold">Piemaksa par mēnesi (€)</th>
                  <th className="pb-2 text-right font-semibold">Kopā</th>
                  <th className="pb-2 text-right font-semibold">No iepr. mēneša</th>
                  <th className="pb-2 text-right font-semibold">Nauda pie viņas</th>
                  <th className="pb-2 text-right font-semibold">Izmaksai</th>
                  <th className="pb-2 pl-3 font-semibold">Izmaksāts (€)</th>
                  <th className="pb-2 text-right font-semibold">Atlikums</th>
                </tr>
              </thead>
              <tbody>
                {summary.map((t) => (
                  <Fragment key={t.name}>
                  <tr className={cn("border-t border-line", kas === t.name && "bg-brand-soft/50")}>
                    <td className="py-2 font-bold">
                      {/* Uzspiežot — šī cilvēka izmaksas pa pasākumiem */}
                      <Link
                        href={kas === t.name ? `/admin/algas?m=${month}` : `/admin/algas?m=${month}&kas=${encodeURIComponent(t.name)}#kas`}
                        className="inline-flex items-center gap-1 underline decoration-line decoration-2 underline-offset-4 hover:decoration-ink"
                      >
                        {t.name}
                        <ChevronDown className={cn("size-3.5 transition-transform", kas === t.name && "rotate-180")} aria-hidden />
                      </Link>
                    </td>
                    <td className="py-2">{t.events}</td>
                    <td className="py-2 text-right">{eur(t.pay)}</td>
                    <td className="py-2 text-right">{eur(t.travel)}</td>
                    <td className="py-2 pl-3">
                      <input type="hidden" name="person" value={t.name} />
                      <span className="flex gap-1.5">
                        <input name={`bonus__${t.name}`} defaultValue={val(t.extra || null)} inputMode="decimal" placeholder="0" className={`${adminInput} max-w-20`} />
                        <input name={`note__${t.name}`} defaultValue={t.note} placeholder="par ko (nav obligāti)" className={`${adminInput} min-w-32`} />
                      </span>
                    </td>
                    <td className="py-2 text-right font-extrabold">{eur(all(t))}</td>
                    <td className="py-2 text-right">{carryOf(t.name) ? eur(carryOf(t.name)) : "—"}</td>
                    <td className="py-2 text-right">{t.cash ? `− ${eur(t.cash)}` : "—"}</td>
                    <td className="py-2 text-right font-bold">{eur(dueOf(t))}</td>
                    <td className="py-2 pl-3">
                      <input type="hidden" name={`due__${t.name}`} value={dueOf(t)} />
                      <input type="hidden" name={`carry__${t.name}`} value={carryOf(t.name)} />
                      <input type="hidden" name={`extra__${t.name}`} value={t.extra} />
                      <span className="flex items-center gap-1.5">
                        <input name={`paid__${t.name}`} defaultValue={val(paidNow.get(t.name)?.paid ?? null)} inputMode="decimal" placeholder="0" className={`${adminInput} max-w-24`} />
                        <label className="inline-flex items-center gap-1 text-xs whitespace-nowrap text-ink-soft">
                          <input type="checkbox" name={`all__${t.name}`} value="1" /> viss
                        </label>
                      </span>
                    </td>
                    {(() => {
                      const left = paidNow.has(t.name) ? dueOf(t) - Number(paidNow.get(t.name)?.paid ?? 0) : dueOf(t);
                      return (
                        <td className={cn("py-2 text-right font-bold", left > 0.004 || left < -0.004 ? "text-destructive" : "text-emerald-700")}>
                          {left > 0.004 ? eur(left) : left < -0.004 ? `jāatdod ${eur(-left)}` : "✓ izmaksāts"}
                        </td>
                      );
                    })()}
                  </tr>
                  {kas === t.name && (
                    <tr id="kas">
                      <td colSpan={10} className="pb-3">
                        {(() => {
                          // Izmaksas pa pasākumiem šim cilvēkam
                          const lines = events
                            .map((e) => {
                              const r = e.rows.find((x) => x.name === t.name);
                              const bonus = e.bonuses.filter((x) => x.name === t.name).reduce((a, x) => a + x.amount, 0);
                              const bonusLabel = e.bonuses.filter((x) => x.name === t.name).map((x) => x.label).join(", ");
                              const cashHeld = e.cash.filter((c) => c.person === t.name).reduce((a, c) => a + Number(c.amount ?? 0), 0);
                              if (!r && !bonus && !cashHeld) return null;
                              const pay = Number(r?.pay ?? 0);
                              const travel = Number(r?.travel ?? 0);
                              return { e, r, pay, travel, bonus, bonusLabel, cashHeld, total: pay + travel + bonus };
                            })
                            .filter((x): x is NonNullable<typeof x> => Boolean(x));
                          const monthly = t.name === "Vanesa" ? ADMIN_MONTHLY + PHONE_MONTHLY : 0;
                          return (
                            <div className="rounded-xl bg-surface/60 p-3 ring-1 ring-line">
                              <table className="w-full text-xs">
                                <thead>
                                  <tr className="text-left text-ink-soft">
                                    <th className="pb-1 font-semibold">Datums</th>
                                    <th className="pb-1 font-semibold">Pasākums</th>
                                    <th className="pb-1 text-right font-semibold">Alga</th>
                                    <th className="pb-1 text-right font-semibold">Ceļa izd.</th>
                                    <th className="pb-1 text-right font-semibold">Piemaksas</th>
                                    <th className="pb-1 text-right font-semibold">Nauda pie viņas</th>
                                    <th className="pb-1 text-right font-semibold">Kopā</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {lines.map((l) => (
                                    <tr key={l.e.b.id} className="border-t border-line">
                                      <td className="py-1 pr-2 whitespace-nowrap">
                                        {l.e.b.event_date!.slice(8, 10)}.{l.e.b.event_date!.slice(5, 7)}. {timeLabel(l.e.b.event_time, l.e.b.inquiry_type === "business" ? null : l.e.b.location).slice(0, 5)}
                                      </td>
                                      <td className="py-1 pr-2">
                                        <a href={`#ev-${l.e.b.id}`} className="font-semibold hover:underline">{l.e.title}</a>
                                        {l.e.who && <span className="text-ink-soft"> · {l.e.who}</span>}
                                        {l.r?.role === "paligs" && <span className="text-ink-soft"> · palīgs</span>}
                                      </td>
                                      <td className="py-1 text-right">{l.r ? eur(l.pay) : "—"}</td>
                                      <td className="py-1 text-right">{l.travel ? eur(l.travel) : "—"}</td>
                                      <td className="py-1 text-right" title={l.bonusLabel}>{l.bonus ? eur(l.bonus) : "—"}</td>
                                      <td className="py-1 text-right">{l.cashHeld ? `− ${eur(l.cashHeld)}` : "—"}</td>
                                      <td className="py-1 text-right font-bold">{eur(l.total)}</td>
                                    </tr>
                                  ))}
                                  {monthly > 0 && (
                                    <tr className="border-t border-line">
                                      <td className="py-1" />
                                      <td className="py-1 pr-2">Administrēšana + LMT (mēnesī)</td>
                                      <td colSpan={4} />
                                      <td className="py-1 text-right font-bold">{eur(monthly)}</td>
                                    </tr>
                                  )}
                                  {t.extra > 0 && (
                                    <tr className="border-t border-line">
                                      <td className="py-1" />
                                      <td className="py-1 pr-2">Piemaksa par mēnesi{t.note ? ` — ${t.note}` : ""}</td>
                                      <td colSpan={4} />
                                      <td className="py-1 text-right font-bold">{eur(t.extra)}</td>
                                    </tr>
                                  )}
                                  {carryOf(t.name) !== 0 && (
                                    <tr className="border-t border-line">
                                      <td className="py-1" />
                                      <td className="py-1 pr-2">Neizmaksāts no iepriekšējā mēneša</td>
                                      <td colSpan={4} />
                                      <td className="py-1 text-right font-bold">{eur(carryOf(t.name))}</td>
                                    </tr>
                                  )}
                                  <tr className="border-t-2 border-ink">
                                    <td className="pt-1 font-extrabold" colSpan={5}>Izmaksai</td>
                                    <td className="pt-1 text-right">{t.cash ? `− ${eur(t.cash)}` : ""}</td>
                                    <td className="pt-1 text-right font-extrabold">{eur(dueOf(t))}</td>
                                  </tr>
                                </tbody>
                              </table>
                            </div>
                          );
                        })()}
                      </td>
                    </tr>
                  )}
                  </Fragment>
                ))}
                <tr className="border-t-2 border-ink">
                  <td className="pt-2 font-extrabold" colSpan={5}>
                    Pavisam kopā
                  </td>
                  <td className="pt-2 text-right font-extrabold">{eur(sum)}</td>
                  <td colSpan={5} />
                </tr>
              </tbody>
            </table>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <input name="new_person" placeholder="+ cits cilvēks (vārds)" className={`${adminInput} max-w-48`} />
              <input name="new_bonus" inputMode="decimal" placeholder="piemaksa €" className={`${adminInput} max-w-28`} />
              <SubmitOnce className={adminSecondary}>Saglabāt piemaksas un izmaksas</SubmitOnce>
            </div>
            </form>
            <p className="mt-2 text-xs text-ink-soft">
              Izmaksāts — cik šomēnes izmaksāts (“viss” — visa summa). Neizmaksātais atlikums automātiski pāriet uz nākamo mēnesi.
            </p>
            {(
              <p className="mt-2 text-xs text-ink-soft">
                Algā automātiski iekļauts: Vanesai administrēšana {eur(ADMIN_MONTHLY)} mēnesī + LMT {eur(PHONE_MONTHLY)} mēnesī + {eur(ADMIN_FEE)} par katru privātpersonas izklaides programmu ({adminCount}×); Keitai telpu tīrīšana {eur(CLEANING_FEE)} par katru telpu nomu ({cleanCount}×).
              </p>
            )}
            {missing > 0 && <p className="mt-2 text-sm font-semibold text-destructive">{missing} reizēm alga vēl nav norādīta — ievadiet zemāk vai standarta cenās.</p>}
          </div>
        )}
      </section>

      {/* Pasākumi */}
      <section className="mt-6 space-y-4">
        {events.map(({ b, title, who, rows, cars, bonuses, cash, adminOff, adminPossible }) => (
          <div key={b.id} id={`ev-${b.id}`} className="scroll-mt-24 rounded-2xl bg-white p-4 ring-1 ring-line sm:p-5">
          <form action={savePayroll.bind(null, b.id)}>
            <p className="font-bold">
              {b.event_date!.slice(8, 10)}.{b.event_date!.slice(5, 7)}. {timeLabel(b.event_time, b.inquiry_type === "business" ? null : b.location)} · {title}
              {who && <span className="font-normal text-ink-soft"> · {who}</span>}
            </p>
            {(() => {
              // Īsi: kādas radošās darbnīcas; zem "Vairāk" — viss rezervācijas teksts
              const ws = workshopsIn(`${b.message ?? ""} ${b.company_name ?? ""}`);
              const text = editableMessage(b.message).trim();
              return (
                <div className="mt-1 text-xs text-ink-soft">
                  <p className="flex flex-wrap gap-x-3 gap-y-0.5">
                    {ws.length > 0 && (
                      <span className="font-semibold text-ink">🎨 {ws.join(", ")}</span>
                    )}
                  </p>
                  <details className="mt-1">
                    <summary className="cursor-pointer font-semibold hover:text-ink">Vairāk informācijas</summary>
                    <dl className="mt-1 grid gap-x-4 gap-y-1 rounded-lg bg-surface/60 p-2 text-ink sm:grid-cols-[auto_1fr]">
                      {(
                        [
                          ["Uzņēmums / iestāde", b.company_name],
                          ["Kontaktpersona", b.parent_name],
                          ["Vieta", atStudio(b.location) ? "Smaidu Darbnīca" : [b.location !== "Izbraukums" ? b.location : null, b.event_city, b.address].filter(Boolean).join(", ")],
                          ["Bērni / dalībnieki", b.children_count ?? b.participants],
                          ["Informācija", text],
                        ] as [string, React.ReactNode][]
                      )
                        .filter(([, v]) => v !== null && v !== undefined && v !== "")
                        .map(([k, v]) => (
                          <div key={k} className="contents">
                            <dt className="text-ink-soft">{k}</dt>
                            <dd className="whitespace-pre-line">{v}</dd>
                          </div>
                        ))}
                    </dl>
                  </details>
                </div>
              );
            })()}
            {helperNeeded(b) && !rows.some((r) => r.role === "paligs") ? (
              <p className="text-xs font-semibold text-amber-700">
                Vajadzīgs palīgs ({atStudio(b.location) ? `${b.children_count} bērni` : "izbraukums"}) — atzīmējiet lomu “Palīgs”
              </p>
            ) : null}
            {bonuses.filter((x) => x.label !== "administrēšana").length ? (
              <p className="text-xs text-ink-soft">{bonuses.filter((x) => x.label !== "administrēšana").map((x) => `+ ${x.name} — ${x.label} ${eur(x.amount)}`).join(" · ")}</p>
            ) : null}
            {adminPossible && (
              <label className="mt-0.5 inline-flex cursor-pointer items-center gap-1.5 text-xs text-ink-soft">
                <input type="hidden" name="admin_fee_shown" value="1" />
                <input type="checkbox" name="admin_fee" value="1" defaultChecked={!adminOff} className="size-3.5 accent-brand" />
                Vanesai administrēšana {eur(ADMIN_FEE)}
              </label>
            )}
            {b.travel_cost ? (
              <p className="text-xs text-ink-soft">
                Ceļa izdevumi rezervācijā: {eur(Number(b.travel_cost))} — ierakstiet tam, kurš vada (netiek dalīti)
                {cars.length ? ` · brauc: ${cars.map((c) => c.driver_name).join(", ")}` : ""}
              </p>
            ) : null}
            {/* Tikai telpu noma (bez programmas) — algu tabulu nerāda: Keitai automātiski 20 € par telpu tīrīšanu */}
            {atStudio(b.location) && b.inquiry_type !== "business" && !(b.program || b.service_slug) && !rows.length ? null : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[460px] text-sm">
                <thead>
                  <tr className="text-left text-ink-soft">
                    <th className="pb-1 font-semibold">Kas</th>
                    <th className="pb-1 font-semibold">Loma</th>
                    <th className="pb-1 font-semibold">Alga (€)</th>
                    <th className="pb-1 font-semibold">Ceļa izdevumi (€)</th>
                    <th className="pb-1" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.person} className="border-t border-line">
                      <td className="py-1.5 pr-2 font-semibold">
                        <input type="hidden" name="person" value={r.person} />
                        <input type="hidden" name={`name__${r.person}`} value={r.name} />
                        {r.person.startsWith("x:") ? (
                          r.name
                        ) : (
                          // Nomainīt cilvēku (piem. Madaras vietā aizbrauca Agija)
                          <select name={`swap__${r.person}`} defaultValue={r.person} className={`${adminInput} max-w-40 font-semibold`} title="Nomainīt, ja pasākumā piedalījās cits cilvēks">
                            {!CALENDAR_HOSTS.some((h) => h.email === r.person) && <option value={r.person}>{r.name}</option>}
                            {CALENDAR_HOSTS.map((h) => (
                              <option key={h.email} value={h.email}>
                                {h.name}
                              </option>
                            ))}
                            <option value="__none__">— nepiedalījās (izņemt)</option>
                          </select>
                        )}
                      </td>
                      <td className="py-1.5 pr-2">
                        <select name={`role__${r.person}`} defaultValue={r.role} className={`${adminInput} max-w-52`}>
                          {ROLES.map((x) => (
                            <option key={x.key} value={x.key}>
                              {x.title}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-1.5 pr-2">
                        {/* Summa redzama uzreiz (standarta vai ievadītā); ja to maina — saglabājas kā ievadīta */}
                        <input type="hidden" name={`std__${r.person}`} value={r.std ?? ""} />
                        <input
                          name={`pay__${r.person}`}
                          defaultValue={val(r.pay)}
                          inputMode="decimal"
                          placeholder="—"
                          className={`${adminInput} max-w-28 ${r.pay === null ? "ring-2 ring-red-300" : ""}`}
                        />
                        <span className="mt-0.5 block text-[11px] text-ink-soft">
                          {r.pay === null ? "nav standarta algas" : r.ownPay !== null && r.ownPay !== r.std ? "ievadīta ar roku" : `standarta · ${r.role === "paligs" ? "palīgs" : title}`}
                        </span>
                      </td>
                      <td className="py-1.5 pr-2">
                        <input name={`travel__${r.person}`} defaultValue={val(r.travel)} inputMode="decimal" placeholder="0" className={`${adminInput} max-w-28`} />
                      </td>
                      <td className="py-1.5 text-xs text-ink-soft">
                        {r.person.startsWith("x:") ? (
                          <label className="inline-flex items-center gap-1">
                            <input type="checkbox" name="remove" value={r.person} /> noņemt
                          </label>
                        ) : !r.savedRow ? (
                          "nav saglabāts"
                        ) : null}
                      </td>
                    </tr>
                  ))}
                  <tr className="border-t border-line">
                    <td className="py-1.5 pr-2">
                      <input name="new_name" placeholder="+ cits cilvēks (vārds)" className={adminInput} />
                    </td>
                    <td className="py-1.5 pr-2">
                      <select name="new_role" defaultValue="paligs" className={`${adminInput} max-w-52`}>
                        {ROLES.map((x) => (
                          <option key={x.key} value={x.key}>
                            {x.title}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-1.5 pr-2">
                      <input name="new_pay" inputMode="decimal" placeholder="alga" className={`${adminInput} max-w-28`} />
                    </td>
                    <td className="py-1.5 pr-2">
                      <input name="new_travel" inputMode="decimal" placeholder="ceļš" className={`${adminInput} max-w-28`} />
                    </td>
                    <td />
                  </tr>
                </tbody>
              </table>
            </div>
            )}
            {/* Klienta nauda, kas palika pie animatores — atskaita no viņas izmaksas */}
            <div className="mt-3 rounded-xl bg-surface/60 p-3">
              <p className="text-xs font-extrabold">
                💶 Nauda pēc pasākuma palika pie
                {cash.length > 0 && (
                  <span className="ml-1 font-bold text-ink">
                    {cash.map((c) => `${c.person} — ${eur(Number(c.amount ?? 0))}${c.note ? ` (${c.note})` : ""}`).join(", ")}
                  </span>
                )}
              </p>
              <div className="mt-2 space-y-1.5">
                {[...cash, { person: "", amount: null }, ...(cash.length ? [] : [{ person: "", amount: null }])].map((c, i) => (
                  <span key={i} className="flex flex-wrap gap-2">
                    <select name="cash_person" defaultValue={c.person} className={`${adminInput} max-w-44`}>
                      <option value="">—</option>
                      {[...new Set([...rows.map((r) => r.name), ...CALENDAR_HOSTS.map((h) => h.name), ...(c.person ? [c.person] : [])])].map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                    <input name="cash_amount" defaultValue={val(c.amount)} inputMode="decimal" placeholder="€" className={`${adminInput} max-w-24`} />
                  </span>
                ))}
              </div>
              <p className="mt-1 text-xs text-ink-soft">Ja sadalīta — norādiet abas. Atskaita no izmaksas.</p>
            </div>
            <div className="mt-3">
              <SubmitOnce className={adminSecondary}>Saglabāt algas</SubmitOnce>
            </div>
          </form>
          </div>
        ))}
      </section>

      {/* Standarta cenas */}
      <details className="mt-8 rounded-2xl bg-white ring-1 ring-line" open={rates.size === 0 || undefined}>
        <summary className="cursor-pointer p-4 font-extrabold sm:p-5">Standarta algas (vienam cilvēkam par pasākumu)</summary>
        <form action={savePayRates} className="border-t border-line p-4 sm:p-5">
          <p className="mb-3 text-sm text-ink-soft">Šī summa automātiski ieliekas katram dalībniekam; konkrētā pasākumā to var izlabot.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {rateKeys.map((r) => (
              <label key={r.key} className="flex items-center justify-between gap-3 rounded-lg bg-surface px-3 py-2 text-sm">
                <span className="font-semibold">{r.title}</span>
                <input type="hidden" name="rate_key" value={r.key} />
                <input type="hidden" name={`rate_title__${r.key}`} value={r.title} />
                <input name={`rate__${r.key}`} defaultValue={val(rates.get(r.key)?.amount ?? helperDefault(r.key))} inputMode="decimal" placeholder="€" className={`${adminInput} max-w-24`} />
              </label>
            ))}
          </div>
          <div className="mt-3">
            <SubmitOnce className={adminSecondary}>Saglabāt standarta algas</SubmitOnce>
          </div>
        </form>
      </details>
    </>
  );
}
