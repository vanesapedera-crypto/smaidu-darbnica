import { atStudio, workshopsOf, type Booking } from "./bookings";
import { CALENDAR_VENUE, OWNER_STAFF_EMAIL, withVenueStaff } from "./calendar";

/** Administrēšana: Vanesai no katras privātpersonas izklaides programmas (ne telpu nomas, ne uzņēmumiem). */
export const ADMIN_FEE = 5;
/** Telpu tīrīšana: Keitai pie katras telpu nomas mūsu telpās. */
export const CLEANING_FEE = 20;
/** Vanesai — standarta administrēšanas maksa mēnesī (pieskaita algai katru mēnesi) */
export const ADMIN_MONTHLY = 100;
/** Vanesai — telefona (LMT) kompensācija mēnesī */
export const PHONE_MONTHLY = 20;

export type Bonus = { person: string; name: string; label: string; amount: number };

/** Automātiskās piemaksas konkrētam pasākumam (pieskaita algai; ar roku nav jāievada). */
export function bonusesFor(b: Pick<Booking, "inquiry_type" | "location" | "program" | "service_slug">, privateSlugs: Set<string>): Bonus[] {
  const out: Bonus[] = [];
  if (b.inquiry_type === "business") return out;
  const slug = b.program || b.service_slug || "";
  if (slug && privateSlugs.has(slug)) out.push({ person: OWNER_STAFF_EMAIL, name: "Vanesa", label: "administrēšana", amount: ADMIN_FEE });
  // Mūsu telpās (telpu noma) — Keita tīra telpas
  if (withVenueStaff(b, []).length) for (const e of CALENDAR_VENUE) out.push({ person: e, name: "Keita", label: "telpu tīrīšana", amount: CLEANING_FEE });
  return out;
}

/**
 * Palīga standarta alga (ja sadaļā "Standarta algas" nav ievadīts cits):
 * SPA un make-up ballītē — 70 €, glitera ballītē — 60 €, pārējās (slaima, Nerf u.c.) — 50 €.
 */
export const HELPER_RATES: { key: string; title: string; amount: number; programs: string[] }[] = [
  { key: "paligs-spa", title: "Palīgs SPA / make-up ballītē", amount: 70, programs: ["spa-ballite", "make-up-ballite"] },
  { key: "paligs-gliters", title: "Palīgs glitera ballītē", amount: 60, programs: ["glitteru-ballite"] },
  { key: "paligs", title: "Palīgs (slaima, Nerf u.c. ballītes)", amount: 50, programs: [] },
];
export const helperDefault = (key: string) => HELPER_RATES.find((h) => h.key === key)?.amount ?? null;
export function helperPay(slug: string | null | undefined, rate: (key: string) => number | null | undefined): number {
  const h = HELPER_RATES.find((x) => x.programs.includes(slug ?? "")) ?? HELPER_RATES[HELPER_RATES.length - 1];
  return rate(h.key) ?? h.amount;
}

/**
 * Vai ballītē vajadzīgs palīgs (atgādinājums algās):
 * SPA / make-up — izbraukumā vienmēr; Smaidu Darbnīcā — no vidējās grupas (7+ bērni);
 * glitera ballīte — lielajā grupā (7+ bērni).
 */
export function helperNeeded(b: Pick<Booking, "program" | "service_slug" | "location" | "children_count">): boolean {
  const slug = b.program || b.service_slug || "";
  const kids = Number(b.children_count ?? 0);
  if (slug === "spa-ballite" || slug === "make-up-ballite") return !atStudio(b.location) || kids >= 7;
  if (slug === "glitteru-ballite") return kids >= 7;
  return false;
}

/** Radošās darbnīcas, kas minētas rezervācijas tekstā (algu sadaļas īsajai informācijai) */
const WORKSHOP_WORDS: [RegExp, string][] = [
  [/eglīš|eglišu/i, "Eglīšu rotājumi"],
  [/piparkūk\w* (krās|apglez)/i, "Piparkūku krāsošana"],
  [/piparkūk\w* cep/i, "Piparkūku cepšana"],
  [/čiekur/i, "Ēdamais čiekurs"],
  [/karamel/i, "Karameles"],
  [/sejas apglez|sejiņ/i, "Sejas apgleznošana"],
  [/saldēj/i, "Saldējuma darbnīca"],
  [/kēksiņ|keksiņ/i, "Kēksiņu dekorēšana"],
  [/nūjiņ/i, "Burvju nūjiņas"],
  [/puzl/i, "3D puzles"],
  [/glitter|glitera tetov/i, "Glitera tetovējumi"],
];
export function workshopsIn(text: string | null | undefined): string[] {
  const t = text ?? "";
  const explicit = workshopsOf(t);
  if (explicit.length) return explicit;
  const found = WORKSHOP_WORDS.filter(([re]) => re.test(t)).map(([, n]) => n);
  if (!found.length && /radoš\w* darbnīc/i.test(t)) found.push("Radošā darbnīca");
  return found;
}
