import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { requireMember } from "@/lib/auth";
import { atStudio, hostsOf, type Booking } from "@/lib/bookings";
import { CALENDAR_HOSTS, CALENDAR_VENUE, staffEmailOf } from "@/lib/calendar";
import { getServices } from "@/lib/content/queries";
import { timeLabel } from "@/lib/dates";
import { supabaseAdmin } from "@/lib/supabase-admin";
import PageHeader from "@/components/admin/PageHeader";
import { adminInput, adminSecondary } from "@/components/admin/styles";
import SubmitOnce from "@/components/admin/SubmitOnce";
import { reportMyCashAll } from "@/app/admin/cash-actions";
import { bonusesFor, helperPay } from "@/lib/payroll";
import { missingTable } from "@/lib/team/files";

export const metadata = { title: "Mana alga" };

const MONTHS = ["janvāris", "februāris", "marts", "aprīlis", "maijs", "jūnijs", "jūlijs", "augusts", "septembris", "oktobris", "novembris", "decembris"];
const eur = (n: number) => `${n.toLocaleString("lv-LV", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

/**
 * "Mana alga": katra meitene redz tikai savu algu — pasākumus mēnesī, algu par katru un ceļa izdevumus (ja vadīja mašīnu).
 * Dati nolasīti ar servera atslēgu un atlasīti tikai ielogotajai (citu algas netiek sūtītas uz pārlūku).
 */
export default async function MyPayPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { role, email } = await requireMember();
  const me = staffEmailOf(role, email);
  const myName = CALENDAR_HOSTS.find((h) => h.email === me)?.name;
  const { m } = await searchParams;
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Riga" });
  const month = m && /^\d{4}-\d{2}$/.test(m) ? m : today.slice(0, 7);
  const first = new Date(`${month}-01T12:00:00Z`);
  const shift = (n: number) => {
    const d = new Date(first);
    d.setUTCMonth(d.getUTCMonth() + n);
    return d.toISOString().slice(0, 7);
  };
  const db = supabaseAdmin();
  if (!db) return <PageHeader title="Mana alga" description="Pagaidām nav pieejams." />;

  const [{ data: bData }, { data: staffData }, { data: payData }, { data: rateData }, { data: carData }, privateS, businessS, { data: mbData }, { data: ppData }, { data: cashData }, releaseRes] = await Promise.all([
    db.from("bookings").select("*").eq("status", "Apstiprināta").gte("event_date", `${month}-01`).lt("event_date", `${shift(1)}-01`).order("event_date").order("event_time"),
    db.from("booking_staff").select("booking_id, email, status").eq("email", me),
    db.from("payroll").select("*").eq("person", me),
    db.from("pay_rates").select("key, amount"),
    db.from("booking_cars").select("booking_id, driver, amount").eq("driver", me),
    getServices("private"),
    getServices("business"),
    // Piemaksa par mēnesi (ievada priekšniecība) — tikai sava
    myName ? db.from("payroll_bonuses").select("amount, note").eq("month", month).eq("person", myName).maybeSingle() : Promise.resolve({ data: null }),
    // Izmaksāts šomēnes un atlikums (ievada priekšniecība)
    myName ? db.from("payroll_payments").select("paid, carry_in, balance").eq("month", month).eq("person", myName).maybeSingle() : Promise.resolve({ data: null }),
    // Klienta nauda, kas pēc pasākuma palika pie manis (atskaita no izmaksas)
    myName ? db.from("booking_cash").select("*").eq("person", myName) : Promise.resolve({ data: [] }),
    // Vai Kristīne šī mēneša algas jau nosūtījusi (līdz tam summas nerāda)
    db.from("payroll_releases").select("released_at").eq("month", month).maybeSingle(),
  ]);
  // Tabulas vēl nav (migrācija nav palaista) — rāda kā līdz šim
  const released = Boolean(releaseRes.data) || missingTable(releaseRes.error);
  const myCash = (cashData ?? []) as { booking_id: string; amount: number | null; note?: string | null }[];
  const cashNote = (id: string) => myCash.find((c) => c.booking_id === id && c.note)?.note ?? "";
  const cashFor = (id: string) => myCash.filter((c) => c.booking_id === id).reduce((t, c) => t + Number(c.amount ?? 0), 0);
  const payment = (ppData ?? null) as { paid: number | null; carry_in: number | null; balance: number | null } | null;
  const monthBonus = (mbData ?? null) as { amount: number | null; note: string | null } | null;
  const extra = Number(monthBonus?.amount ?? 0);
  const titles = new Map([...privateS, ...businessS].map((s) => [s.slug, s.title]));
  const rates = new Map(((rateData ?? []) as { key: string; amount: number | null }[]).map((r) => [r.key, r.amount]));
  const staff = (staffData ?? []) as { booking_id: string; status: string }[];
  const pays = (payData ?? []) as { booking_id: string; pay: number | null; travel: number | null; role?: string | null }[];
  const cars = (carData ?? []) as { booking_id: string; amount: number | null }[];

  const rateFor = (b: Booking, role?: string | null) => {
    if (role === "paligs") return helperPay(b.program || b.service_slug, (k) => rates.get(k));
    const slug = b.program || b.service_slug || "";
    return (slug && rates.get(slug)) ?? (b.inquiry_type === "business" ? rates.get("uznemums") : atStudio(b.location) ? rates.get("telpu-noma") : undefined) ?? rates.get("default") ?? null;
  };
  const privateSlugs = new Set(privateS.map((s) => s.slug));
  const myBonus = (b: Booking) => bonusesFor(b, privateSlugs).filter((x) => x.person === me);
  const rows = ((bData ?? []) as Booking[])
    .filter((b) => {
      if (myBonus(b).length) return true;
      // Algu sadaļā nomainīts: aizvietota — nav; ielikta citas vietā — ir
      const saved = pays.find((x) => x.booking_id === b.id);
      if (saved?.role === "aizvietots") return false;
      if (saved) return true;
      const s = staff.find((x) => x.booking_id === b.id);
      if (s) return s.status !== "nevar";
      return Boolean(myName && hostsOf(b.message).split(/,\s*/).includes(myName)) || cars.some((c) => c.booking_id === b.id);
    })
    .map((b) => {
      const p = pays.find((x) => x.booking_id === b.id);
      const slug = b.program || b.service_slug || "";
      const title = b.inquiry_type === "business" ? b.company_name || titles.get(slug) || "Pasākums" : [atStudio(b.location) && "Telpu noma", titles.get(slug)].filter(Boolean).join(" + ") || "Pasākums";
      return {
        b,
        title,
        // Keitai telpu nomā — tikai piemaksa par telpu tīrīšanu (nav animatore)
        pay: p?.pay ?? (myBonus(b).some((x) => x.label === "telpu tīrīšana") ? 0 : rateFor(b, p?.role)),
        // No kurienes alga: ievadīta ar roku vai standarta (pēc programmas / lomas)
        source: p?.pay != null ? "norādīja vadība" : myBonus(b).some((x) => x.label === "telpu tīrīšana") ? "telpu tīrīšana" : p?.role === "paligs" ? "standarta · palīgs" : "standarta alga",
        bonus: myBonus(b),
        travel: p && p.travel !== null ? Number(p.travel) : cars.filter((c) => c.booking_id === b.id).reduce((t, c) => t + Number(c.amount ?? 0), 0),
      };
    });
  // Keitai (telpu kopēja) — naudu norāda tikai par telpu nomām; pārējām — visi savi pasākumi
  const cashRows = CALENDAR_VENUE.includes(me) ? rows.filter((r) => r.bonus.some((x) => x.label === "telpu tīrīšana")) : rows;
  const pay = rows.reduce((t, r) => t + Number(r.pay ?? 0), 0);
  const travel = rows.reduce((t, r) => t + r.travel, 0);
  const bonus = rows.reduce((t, r) => t + r.bonus.reduce((a, x) => a + x.amount, 0), 0);

  return (
    <>
      <PageHeader title="Mana alga" description="Tikai tavi pasākumi un tava alga. Summas var precizēt Vanesa vai Kristīne." />
      <div className="mt-6 flex items-center justify-between gap-3">
        <Link href={`/admin/mana-alga?m=${shift(-1)}`} className={adminSecondary} aria-label="Iepriekšējais mēnesis">
          <ChevronLeft className="size-4" aria-hidden />
        </Link>
        <h2 className="text-lg font-extrabold capitalize">
          {MONTHS[first.getUTCMonth()]} {first.getUTCFullYear()}
        </h2>
        <Link href={`/admin/mana-alga?m=${shift(1)}`} className={adminSecondary} aria-label="Nākamais mēnesis">
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      </div>

      {!released && (
        <p className="mt-6 rounded-2xl bg-brand-soft px-4 py-3 text-sm font-semibold ring-1 ring-line">
          Alga par šo mēnesi vēl nav nosūtīta. Kad Kristīne to nosūtīs, šeit parādīsies summas un tu saņemsi paziņojumu.
        </p>
      )}
      <section className="mt-6 grid gap-3 sm:grid-cols-3">
        {(released
          ? [
              ["Pasākumi", String(rows.length)],
              ["Alga" + (extra ? " + piemaksa" : ""), eur(pay + bonus + extra)],
              ["Kopā ar ceļa izdevumiem", eur(pay + bonus + extra + travel)],
            ]
          : [["Pasākumi", String(rows.length)]]
        ).map(([k, v]) => (
          <div key={k} className="rounded-2xl bg-white p-4 ring-1 ring-line">
            <p className="text-sm text-ink-soft">{k}</p>
            <p className="mt-1 text-2xl font-extrabold">{v}</p>
          </div>
        ))}
      </section>
      {released && payment && (
        <p className="mt-3 rounded-2xl bg-white px-4 py-3 text-sm ring-1 ring-line">
          {Number(payment.carry_in ?? 0) > 0 && <>No iepriekšējā mēneša: <b>{eur(Number(payment.carry_in))}</b> · </>}
          Izmaksāts: <b>{eur(Number(payment.paid ?? 0))}</b> ·{" "}
          {Number(payment.balance ?? 0) > 0.004 ? (
            <>
              Atlikums (pāriet uz nākamo mēnesi): <b className="text-destructive">{eur(Number(payment.balance))}</b>
            </>
          ) : (
            <b className="text-emerald-700">✓ viss izmaksāts</b>
          )}
        </p>
      )}
      {released && extra > 0 && (
        <p className="mt-3 rounded-2xl bg-emerald-50 px-4 py-3 text-sm ring-1 ring-emerald-200">
          Piemaksa par mēnesi: <b>{eur(extra)}</b>
          {monthBonus?.note ? ` — ${monthBonus.note}` : ""}
        </p>
      )}

      <section className="mt-6 rounded-2xl bg-white p-4 ring-1 ring-line sm:p-5">
        {rows.length === 0 ? (
          <p className="text-sm text-ink-soft">Šajā mēnesī tev pasākumu nav.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[440px] text-sm">
              <thead>
                <tr className="text-left text-ink-soft">
                  <th className="pb-2 font-semibold">Datums</th>
                  <th className="pb-2 font-semibold">Pasākums</th>
                  {released && <th className="pb-2 text-right font-semibold">Alga</th>}
                  {released && <th className="pb-2 text-right font-semibold">Ceļa izdevumi</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.b.id} className="border-t border-line">
                    <td className="py-2 whitespace-nowrap">
                      {r.b.event_date!.slice(8, 10)}.{r.b.event_date!.slice(5, 7)}. {timeLabel(r.b.event_time, r.b.inquiry_type === "business" ? null : r.b.location).slice(0, 5)}
                    </td>
                    <td className="py-2 font-semibold">
                      {r.title}
                      {released && r.bonus.map((x) => (
                        <span key={x.label} className="block text-xs font-normal text-ink-soft">
                          {x.label} ({eur(x.amount)}, iekļauts algā)
                        </span>
                      ))}
                    </td>
                    {released && (
                      <td className="py-2 text-right">{r.pay === null && !r.bonus.length ? <span className="text-ink-soft">vēl nav norādīta</span> : eur(Number(r.pay ?? 0) + r.bonus.reduce((a, x) => a + x.amount, 0))}
                        <span className="block text-[11px] text-ink-soft">{r.source}</span></td>
                    )}
                    {released && <td className="py-2 text-right">{r.travel ? eur(r.travel) : "—"}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Paņemtā nauda — klienta nauda, kas pēc pasākuma palika pie manis */}
      {cashRows.length > 0 && (
        <section className="mt-6 rounded-2xl bg-white p-4 ring-1 ring-line sm:p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-base font-extrabold">💶 Paņemtā nauda</h3>
            {cashRows.some((r) => cashFor(r.b.id)) && (
              <p className="text-sm">
                Kopā pie tevis: <b>{eur(cashRows.reduce((t, r) => t + cashFor(r.b.id), 0))}</b> <span className="text-ink-soft">· atskaitīts no izmaksas</span>
              </p>
            )}
          </div>
          <p className="mt-1 text-sm text-ink-soft">Ja pēc pasākuma klienta nauda palika pie tevis, ieraksti summu.</p>
          <form action={reportMyCashAll} className="mt-3">
            <ul className="divide-y divide-line">
              {cashRows.map((r) => (
                <li key={r.b.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 py-2">
                  <span className="min-w-0 truncate text-sm">
                    <span className="text-ink-soft">{r.b.event_date!.slice(8, 10)}.{r.b.event_date!.slice(5, 7)}.</span> <b>{r.title}</b>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    <input type="hidden" name="booking" value={r.b.id} />
                    <input
                      name={`cash__${r.b.id}`}
                      defaultValue={cashFor(r.b.id) ? String(cashFor(r.b.id)).replace(".", ",") : ""}
                      inputMode="decimal"
                      placeholder="0"
                      className={`${adminInput} w-24 text-right`}
                    />
                    <span className="text-sm text-ink-soft">€</span>
                    <input name={`cashnote__${r.b.id}`} defaultValue={cashNote(r.b.id)} placeholder="komentārs" className={`${adminInput} w-44 sm:w-56`} />
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-3">
              <SubmitOnce className={adminSecondary}>Saglabāt</SubmitOnce>
            </div>
          </form>
        </section>
      )}
    </>
  );
}
