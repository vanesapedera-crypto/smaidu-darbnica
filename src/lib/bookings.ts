/**
 * Pasākums, kas pārvērsts no vecā izbraukuma ieraksta (komandas grafika) — tā Google kalendāra ierakstu
 * Vanesa uztur ar roku, tāpēc sistēma Google kalendārā to neaiztiek (neveido otru ierakstu, neatjauno, neizņem).
 */
export const CONVERTED_NOTE = "Pārvērsts no izbraukuma ieraksta";
/** Kas pievienoja rezervāciju: konkrēts cilvēks panelī, vecais izbraukumu saraksts vai klients mājaslapā */
export function addedBy(b: { created_by?: string | null; admin_notes?: string | null }): string {
  if (b.created_by) return b.created_by;
  const n = b.admin_notes ?? "";
  if (n.includes(CONVERTED_NOTE)) return "No vecā izbraukumu saraksta";
  if (n.includes("Pievienots panelī")) return "Panelī (pirms 26.11 — nav zināms, kurš)";
  return "Klients mājaslapā";
}
export const googleManaged = (b: { admin_notes?: string | null }) => !(b.admin_notes ?? "").includes(CONVERTED_NOTE);

/**
 * Programmas, kas mājaslapā pašlaik nav redzamas (sarakstā, kartē, savā lapā) — piem. sezona beigusies.
 * Esošās rezervācijas panelī, e-pastos un kalendārā tāpat rāda ar pilno nosaukumu. Atkal rādīt — izņemt no saraksta.
 */
export const HIDDEN_PROGRAMS: string[] = [];
export const isHiddenProgram = (slug: string | null | undefined) => HIDDEN_PROGRAMS.includes(slug ?? "");
/** Sezonas piedāvājums — sadaļā "Izklaides programmas" augšā, atsevišķi no ballīšu programmām */
export const SEASONAL_PROGRAMS = ["ziemassvetki-bernudarza", "ziemassvetki-tukums", "ziemassvetki-dobele", "minioni-atklaj-manu-pasauli"];

/** Pieteikumu statusi — tie paši, kas tika izmantoti iepriekšējā paneļa versijā. */
export const BOOKING_STATUSES = ["Jauns", "Apstiprināta", "Atcelta"] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export type Booking = {
  id: string;
  created_at: string | null;
  /** Kurš pievienoja panelī ("Vanesa", "Kristīne"); mājaslapas pieteikumiem — null */
  created_by?: string | null;
  inquiry_type: "business" | "private" | null;
  status: BookingStatus | null;
  parent_name: string | null;
  phone: string | null;
  email: string | null;
  company_name: string | null;
  contact_role: string | null;
  program: string | null;
  service_slug: string | null;
  event_type: string | null;
  event_city: string | null;
  participants: number | null;
  budget_range: string | null;
  children_count: number | null;
  child_age: string | null;
  event_date: string | null;
  event_time: string | null;
  location: string | null;
  address: string | null;
  accept_travel_fee: boolean | null;
  /** Attālums turp un atpakaļ (km) un ceļa izdevumi (€) izbraukuma ballītēm */
  travel_km: number | null;
  travel_cost: number | null;
  message: string | null;
  admin_notes: string | null;
  /** Klienta apstiprinājums (sk. migrāciju 20261005090000): žetons saitei, kad nosūtīts e-pasts, kad klients apstiprināja */
  confirm_token?: string | null;
  confirmation_sent_at?: string | null;
  client_confirmed_at?: string | null;
  client_reminded_at?: string | null;
  /** Klients pats atcēla rezervāciju no savas saites (statuss tad ir "Atcelta") */
  client_cancelled_at?: string | null;
  /** Kad klientam nosūtīts atsauksmes pieprasījums (sk. migrāciju 20261012090000) */
  review_requested_at?: string | null;
  /** Kāpēc atcelta (administratore ieraksta panelī; sk. migrāciju 20261115100000) */
  cancel_reason?: string | null;
};

/**
 * Programmas, kurām bērnu skaitam nav nozīmes (cena no tā nav atkarīga) — formā bērnu skaits un gaviļnieka vecums
 * nav obligāti (bērnu vecums ir obligāts visām programmām), un apstiprinājumā nav lūguma paziņot par bērnu skaita izmaiņām. Tāpat ir telpu nomai bez programmas.
 */
export const NO_HEADCOUNT_PROGRAMS = ["parsteiguma-tels", "ziemassvetki-bernudarza"];
/** Vai rezervācijai ir svarīgs bērnu skaits (ir izklaides programma, un tā nav izņēmumu sarakstā) */
export const needsHeadcount = (program: string | null | undefined) => Boolean(program) && !NO_HEADCOUNT_PROGRAMS.includes(program as string);

/**
 * Programmas iestādēm (bērnudārziem) — notiek tikai izbraukumā, un tām ir sava lapa ar rezervācijas formu:
 * cena ir bez PVN ("+ PVN"), izbraukuma piemaksu nepiemēro (ceļa izdevumi par km — kā izbraukuma ballītēm),
 * un kopējā ballīšu rezervācijas formā tās neparādās.
 */
export const INSTITUTION_PROGRAMS = ["ziemassvetki-bernudarza"];
export const isInstitutionProgram = (program: string | null | undefined) => INSTITUTION_PROGRAMS.includes(program ?? "");

/** Izklaides programmu cenām pierakstām "+ PVN" (PVN netiek pieskaitīts) — izņemot šīs programmas */
export const NO_VAT_PROGRAMS = ["ziemassvetki-dobele", "ziemassvetki-tukums"];
export const programPlusVat = (program: string | null | undefined) => !NO_VAT_PROGRAMS.includes(program ?? "");

/**
 * Programmas, kas notiek noteiktā vietā (ne mūsu telpās, ne klienta adresē) — piem. "Ziemassvētki “Pilsētas mājā” Dobelē".
 * `name` — norises vieta (glabājas pieteikuma laukā `location`), `address` — kalendāram un apstiprinājumam.
 * Šīm programmām nav ne telpu nomas, ne ceļa izdevumu, un laiks ir brīvi izvēlams.
 */
export const FIXED_VENUES: Record<string, { name: string; address: string; hours: number }> = {
  "ziemassvetki-dobele": { name: "“Pilsētas māja” Dobelē", address: "“Pilsētas māja”, Dobele", hours: 1 },
  // Tā pati programma mūsu telpās — telpu noma iekļauta cenā (aizņem telpas 1 h; Keita pievienojas kā telpu nomai)
  "ziemassvetki-tukums": { name: "Smaidu Darbnīca, Tukums", address: "Smaidu Darbnīca, Pasta iela 25, Tukums", hours: 2 },
};
export const fixedVenue = (program: string | null | undefined) => FIXED_VENUES[program ?? ""];
/** Norises vietas adrese, ja pieteikums ir kādā no FIXED_VENUES vietām; citādi undefined */
export const fixedVenueAddress = (location: string | null | undefined) =>
  Object.values(FIXED_VENUES).find((v) => v.name === location)?.address;
/** Programmas ilgums stundās, ja pieteikums ir kādā no FIXED_VENUES vietām (laikam rāda "09:00–10:00") */
export const fixedVenueHours = (location: string | null | undefined) =>
  Object.values(FIXED_VENUES).find((v) => v.name === location)?.hours;
/** Vai pieteikums ir mūsu telpās (Pasta iela 25) — nevis izbraukumā un nevis kādā no FIXED_VENUES vietām */
export const atStudio = (location: string | null | undefined) => location !== "Izbraukums" && !fixedVenueAddress(location);

/**
 * Programmas bērnu grupām (bērnudārziem, skolām) — ar savu lapu un rezervācijas formu: jānorāda iestādes vai grupas
 * nosaukums un bērnu skaits, gaviļnieka vecumu neprasa; kopējā ballīšu rezervācijas formā tās neparādās.
 */
/** "minioni-atklaj-manu-pasauli" — izrāde bērnudārziem: lapā ir pieprasījuma forma (nevis rezervācija) */
export const GROUP_PROGRAMS = [...INSTITUTION_PROGRAMS, "ziemassvetki-dobele", "ziemassvetki-tukums", "minioni-atklaj-manu-pasauli"];
export const isGroupProgram = (program: string | null | undefined) => GROUP_PROGRAMS.includes(program ?? "");

/**
 * Nedēļas dienas, kurās programmu var rezervēt (0 — svētdiena, 1 — pirmdiena … 6 — sestdiena).
 * Programmām, kuru šeit nav, der jebkura diena.
 */
export const ALLOWED_WEEKDAYS: Record<string, number[]> = {};

/**
 * Konkrēti pieejamie laiki programmai (datums YYYY-MM-DD → sākuma laiki). Ja programmai tie ir norādīti,
 * formā datumu un laiku neievada, bet izvēlas no šiem laikiem; jau rezervētie laiki nav izvēlami
 * (sk. booked_program_slots datubāzē), un serveris citus laikus nepieņem. Jaunu laiku pievieno šeit.
 */
export const PROGRAM_SLOTS: Record<string, { date: string; times: string[] }[]> = {
  // Atjaunota 01.12 — pieejams tikai viens papildu laiks
  "ziemassvetki-dobele": [{ date: "2026-12-15", times: ["13:30"] }],
  // Ziemassvētki klasēm Smaidu Darbnīcā (2 h) — šajos laikos telpu noma citiem automātiski aizņemta (sk. lib/availability.ts)
  "ziemassvetki-tukums": [
    { date: "2026-12-11", times: ["10:00"] },
    { date: "2026-12-14", times: ["10:00"] },
    { date: "2026-12-15", times: ["15:00"] },
    { date: "2026-12-16", times: ["10:00"] },
    { date: "2026-12-17", times: ["10:00", "14:00"] },
    { date: "2026-12-21", times: ["10:00"] },
    { date: "2026-12-22", times: ["10:00"] },
  ],
};
export const programSlots = (program: string | null | undefined) => PROGRAM_SLOTS[program ?? ""];
export const SLOT_TAKEN_TEXT = "Šis laiks jau ir aizņemts — lūdzu, izvēlieties citu laiku.";
/** Vai datums un laiks ir starp programmas pieejamajiem laikiem (ja programmai tādi ir norādīti) */
export function isProgramSlot(program: string | null | undefined, date: string | null | undefined, time: string | null | undefined): boolean {
  const slots = programSlots(program);
  if (!slots) return true;
  return slots.some((s) => s.date === (date ?? "").slice(0, 10) && s.times.includes((time ?? "").slice(0, 5)));
}
export const WEEKDAY_TEXT = "Programma notiek no pirmdienas līdz ceturtdienai — lūdzu, izvēlieties citu datumu.";
export const WEEKDAY_HINT = "Rezervēt var pirmdienas–ceturtdienas.";
export const allowedWeekdays = (program: string | null | undefined) => ALLOWED_WEEKDAYS[program ?? ""];
export function isWeekdayBlocked(program: string | null | undefined, date: string | null | undefined): boolean {
  const days = allowedWeekdays(program);
  if (!days || !date) return false;
  return !days.includes(new Date(`${date.slice(0, 10)}T12:00:00Z`).getUTCDay());
}

/**
 * Vienīgie datumi, kuros programmu var rezervēt (YYYY-MM-DD). Ja programmai tie ir norādīti, formā datumu izvēlas
 * no šī saraksta (laiks — brīvi), un serveris citus datumus nepieņem. Pilnībā aizņemtie (FULLY_BOOKED_DATES) netiek piedāvāti.
 */
export const ALLOWED_DATES: Record<string, string[]> = {};
export const allowedDates = (program: string | null | undefined) => ALLOWED_DATES[program ?? ""];
export const isDateAllowed = (program: string | null | undefined, date: string | null | undefined) => {
  const dates = allowedDates(program);
  return !dates || !date || dates.includes(date.slice(0, 10));
};
/**
 * Īpaši nosacījumi konkrētām dienām: dienā pieejami tikai norādītie laika logi.
 * Logs: `from` — agrākais sākums, `until` — programmai jābeidzas līdz (ilgums — `minutes`),
 * `max` — cik komandu logā ir pieejams, `variants` — šajā logā pieejamie programmas varianti,
 * `cost` — cik komandas aizņem variants (ja nav norādīts — 1), `label` — nosaukums tekstā.
 */
export type DayWindow = { label: string; from?: string; until?: string; max?: number; variants?: string[]; cost?: Record<string, number> };
export const DAY_RULES: Record<string, { minutes: number; days: Record<string, DayWindow[]> }> = {};
export const dayWindows = (program: string | null | undefined, date: string | null | undefined): DayWindow[] | undefined =>
  DAY_RULES[program ?? ""]?.days[(date ?? "").slice(0, 10)];
export const hasDayRules = (program: string | null | undefined) => Boolean(DAY_RULES[program ?? ""]);
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const hm = (t: string) => `${Number(t.slice(0, 2))}.${t.slice(3, 5)}`;
/** Laika logi, kuros iekļaujas programma ar šo sākuma laiku */
export function windowsAt(program: string | null | undefined, date: string | null | undefined, time: string | null | undefined): DayWindow[] {
  const windows = dayWindows(program, date);
  if (!windows || !time || !/^\d{1,2}:\d{2}/.test(time)) return [];
  const start = toMin(time.padStart(5, "0"));
  const end = start + (DAY_RULES[program ?? ""]?.minutes ?? 0);
  return windows.filter((w) => (!w.from || start >= toMin(w.from)) && (!w.until || end <= toMin(w.until)));
}
/** Variantu nosaukumus salīdzina bez lielo/mazo burtu un atstarpju atšķirībām ("Divi Rūķi" = "Divi rūķi") */
export const sameVariant = (a: string | null | undefined, b: string | null | undefined) =>
  (a ?? "").trim().replace(/\s+/g, " ").toLocaleLowerCase("lv") === (b ?? "").trim().replace(/\s+/g, " ").toLocaleLowerCase("lv");
const costOf = (w: DayWindow, variant: string) =>
  Object.entries(w.cost ?? {}).find(([k]) => sameVariant(k, variant))?.[1] ?? 1;
/** Cik komandu logā jau aizņemts. `booked` — "YYYY-MM-DD HH:MM|variants" (sk. booked_program_variants) */
function usedIn(program: string | null | undefined, date: string, w: DayWindow, booked: string[]): number {
  const day = date.slice(0, 10);
  return booked.reduce((sum, b) => {
    const [when, raw = ""] = b.split("|");
    if (!when.startsWith(day) || !windowsAt(program, day, when.slice(11, 16)).includes(w)) return sum;
    const variant = raw.trim();
    // Ja variants nav zināms (datubāzē nav booked_program_variants), pieņem, ka logs ir pilns
    if (!variant && w.cost) return sum + (w.max ?? 1);
    return sum + costOf(w, variant);
  }, 0);
}
/** Varianti, ko logā vēl var rezervēt */
export function windowFreeVariants(program: string | null | undefined, date: string, w: DayWindow, booked: string[]): string[] {
  const left = (w.max ?? Infinity) - usedIn(program, date, w, booked);
  return (w.variants ?? [""]).filter((v) => costOf(w, v) <= left);
}
export function isWindowFull(program: string | null | undefined, date: string, w: DayWindow, booked: string[]): boolean {
  return windowFreeVariants(program, date, w, booked).length === 0;
}
/** Brīvie logi šajā laikā (ja laiks nav norādīts — visi brīvie logi dienā) */
export function freeWindows(program: string | null | undefined, date: string, time: string | null | undefined, booked: string[]): DayWindow[] {
  const ws = time ? windowsAt(program, date, time) : (dayWindows(program, date) ?? []);
  return ws.filter((w) => !isWindowFull(program, date, w, booked));
}
/** Varianti, ko šajā laikā vēl var rezervēt (tukšs saraksts — logiem nav variantu ierobežojuma vai nav brīvu) */
export function freeVariantsAt(program: string | null | undefined, date: string, time: string | null | undefined, booked: string[]): string[] {
  return [...new Set(freeWindows(program, date, time, booked).flatMap((w) => windowFreeVariants(program, date, w, booked)).filter(Boolean))];
}
/** Vai dienā visi logi ir aizņemti */
export function isDayFull(program: string | null | undefined, date: string, booked: string[]): boolean {
  const windows = dayWindows(program, date);
  return Boolean(windows?.length) && freeWindows(program, date, null, booked).length === 0;
}
const hhmm = (min: number) => `${Math.floor(min / 60)}.${String(min % 60).padStart(2, "0")}`;
/**
 * Logi sagrupēti pēc laika — pa rindai, piem.
 * "Rītā (sākums līdz plkst. 12.00): Rūķis un Ziemassvētku vecītis vai Divi rūķi"
 */
function windowLines(program: string | null | undefined, windows: DayWindow[], variantsOf: (w: DayWindow) => string[] = (w) => w.variants ?? []): string[] {
  const minutes = DAY_RULES[program ?? ""]?.minutes ?? 0;
  const groups = new Map<string, DayWindow[]>();
  for (const w of windows) {
    const when = [w.from && `no plkst. ${hm(w.from)}`, w.until && `līdz plkst. ${hhmm(toMin(w.until) - minutes)}`].filter(Boolean).join(" ");
    const key = `${w.label.charAt(0).toUpperCase()}${w.label.slice(1)} (sākums ${when})`;
    groups.set(key, [...(groups.get(key) ?? []), w]);
  }
  return [...groups].map(([k, ws]) => {
    const variants = [...new Set(ws.flatMap(variantsOf))];
    return `${k}${variants.length ? `: ${variants.join(" vai ")}` : ""}`;
  });
}
/** Brīvie laiki dienā pa rindai (rāda zem datuma) */
export function dayRuleLines(program: string | null | undefined, date: string | null | undefined, booked: string[] = []): string[] {
  const free = freeWindows(program, date ?? "", null, booked);
  return windowLines(program, free, (w) => windowFreeVariants(program, date ?? "", w, booked));
}
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- vienots paraksts ar pārējām teksta funkcijām
export const outsideWindowsText = (program: string | null | undefined, date: string | null | undefined) =>
  "Šajā laikā programma nav pieejama — lūdzu, izvēlieties kādu no pieejamajiem laikiem (sk. augstāk).";
export const variantNotFreeText = (variants: string[]) =>
  `Šajā laikā pieejams tikai ${variants.map((v) => `“${v}”`).join(" vai ")}.`;
export const WINDOW_TAKEN_TEXT = "Šis laiks jau ir aizņemts — lūdzu, izvēlieties citu laiku vai datumu.";
export const DAY_FULL_TEXT = "Šis datums jau ir aizņemts — lūdzu, izvēlieties citu datumu.";

export const DATE_NOT_ALLOWED_TEXT = "Lūdzu, izvēlieties kādu no pieejamajiem datumiem.";

/**
 * Pilnībā aizņemtie datumi pa programmām (YYYY-MM-DD): šajos datumos programmu rezervēt nevar —
 * forma to neļauj, un serveris pieteikumu noraida. Pārējās programmas un telpu nomu tas neietekmē.
 * Jaunu datumu pievieno šeit.
 */
export const FULLY_BOOKED_DATES: Record<string, string[]> = {};
export const fullyBookedDates = (program: string | null | undefined) => FULLY_BOOKED_DATES[program ?? ""] ?? [];
export const isFullyBooked = (program: string | null | undefined, date: string | null | undefined) =>
  Boolean(date) && fullyBookedDates(program).includes((date as string).slice(0, 10));
export const FULLY_BOOKED_TEXT = "Šis datums ir pilnībā aizņemts — lūdzu, izvēlieties citu datumu.";

/** Pēc cik dienām bez klienta apstiprinājuma rezervāciju izceļ un atgādina (WhatsApp / SMS) */
export const CONFIRM_DAYS = 3;

/** Saite, ar kuru klients apstiprina rezervāciju; null, ja žetona vēl nav (migrācija nav palaista) */
export function confirmPath(b: Pick<Booking, "id" | "confirm_token">): string | null {
  return b.confirm_token ? `/rezervacija/${b.id}?k=${b.confirm_token}` : null;
}

/** Telefona numurs starptautiskā formātā bez "+" (WhatsApp saitei): 8 cipari → Latvijas numurs */
export function phoneDigits(phone: string | null): string {
  const digits = (phone ?? "").replace(/\D/g, "");
  return digits.length === 8 ? `371${digits}` : digits;
}

/** "7. novembris plkst. 18:00" → "7. novembrī plkst. 18:00" (teikumā "rezervācija … gaida") */
const MONTH_LOCATIVE: Record<string, string> = {
  janvāris: "janvārī", februāris: "februārī", marts: "martā", aprīlis: "aprīlī", maijs: "maijā", jūnijs: "jūnijā",
  jūlijs: "jūlijā", augusts: "augustā", septembris: "septembrī", oktobris: "oktobrī", novembris: "novembrī", decembris: "decembrī",
};
const whenLocative = (when: string) => when.replace(/\p{L}+/u, (m) => MONTH_LOCATIVE[m.toLowerCase()] ?? m);

/**
 * "7. novembris plkst. 18:00–21:00" → "7. novembrī no plkst. 18.00 līdz 21.00";
 * "7. novembris plkst. 18:00" → "7. novembrī plkst. 18.00"
 */
const whenText = (when: string) =>
  whenLocative(when)
    .replace(/plkst\. (\d{1,2}):(\d{2})[–-](\d{1,2}):(\d{2})/, "no plkst. $1.$2 līdz $3.$4")
    .replace(/plkst\. (\d{1,2}):(\d{2})/, "plkst. $1.$2");

/** Atgādinājuma teksts klientam (WhatsApp / SMS) ar apstiprināšanas saiti */
export function reminderText(when: string, url: string): string {
  return [
    "Sveiki! 🌿",
    `Atgādinām, ka Jūsu rezervācija ${whenText(when)} vēl gaida apstiprinājumu.`,
    "Lūdzu, apstipriniet savu rezervāciju šeit:",
    url,
    "Paldies, un uz tikšanos!",
    "Smaidu Darbnīca ✨",
  ].join("\n");
}

/*
 * Īsā apstiprināšanas saite ziņām: /r/<kods> — rezervācijas ID un žetons saspiesti vienā base64url kodā
 * (43 rakstzīmes garās adreses /rezervacija/<id>?k=<žetons> vietā). Atverot tā pāradresē uz pilno saiti.
 */
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
function hexToB64url(hex: string): string {
  const bytes = hex.match(/../g)!.map((h) => parseInt(h, 16));
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    const chars = [18, 12, 6, 0].map((sh) => B64[(n >> sh) & 63]);
    out += chars.slice(0, i + 2 < bytes.length ? 4 : i + 1 < bytes.length ? 3 : 2).join("");
  }
  return out;
}
function b64urlToHex(code: string): string {
  let bits = "";
  for (const ch of code) {
    const v = B64.indexOf(ch);
    if (v < 0) return "";
    bits += v.toString(2).padStart(6, "0");
  }
  return (bits.slice(0, bits.length - (bits.length % 8)).match(/.{8}/g) ?? []).map((b) => parseInt(b, 2).toString(16).padStart(2, "0")).join("");
}
export function shortConfirmPath(b: Pick<Booking, "id" | "confirm_token">): string | null {
  const id = b.id.replace(/-/g, "");
  if (!b.confirm_token || !/^[0-9a-f]{32}$/i.test(id) || !/^[0-9a-f]+$/i.test(b.confirm_token) || b.confirm_token.length % 2) return null;
  return `/r/${hexToB64url(id + b.confirm_token)}`;
}
/** /r/<kods> → pilnā apstiprināšanas saite; null, ja kods nederīgs */
export function decodeShortConfirm(code: string): string | null {
  const hex = b64urlToHex(code);
  if (hex.length < 32 + 16) return null;
  const id = hex.slice(0, 32).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
  return `/rezervacija/${id}?k=${hex.slice(32)}`;
}

/** Kas vada programmu — glabājas ziņojuma rindā "Vada: Agija, Gunta" (izvēlas panelī, apstiprinot vai labojot) */
export function hostsOf(message: string | null | undefined): string {
  return message?.match(/^Vada:[ \t]*([^\n]+)/m)?.[1]?.trim() ?? "";
}

/** Ieliek (vai nomaina) ziņojumā rindu "Vada: …"; tukšs — rindu izņem */
export function withHostsLine(message: string | null | undefined, names: string): string {
  const clean = (message ?? "").replace(/\n*^Vada:[^\n]*$/m, "").trim();
  return names ? [clean, `Vada: ${names}`].filter(Boolean).join("\n\n") : clean;
}

/** Citi cilvēki pasākumā (ne no komandas saraksta, piem. "Ramona, Agris") — rinda "Arī piedalās: …" */
export function othersOf(message: string | null | undefined): string {
  return message?.match(/^Arī piedalās:[ \t]*([^\n]+)/m)?.[1]?.trim() ?? "";
}
export function withOthersLine(message: string | null | undefined, names: string): string {
  const clean = (message ?? "").replace(/\n*^Arī piedalās:[^\n]*$/m, "").trim();
  return names ? [clean, `Arī piedalās: ${names}`].filter(Boolean).join("\n\n") : clean;
}

/** Radošās darbnīcas pasākumā — rinda "Radošās darbnīcas: Eglīšu rotājumi, Karameles" */
export function workshopsOf(message: string | null | undefined): string[] {
  return (message?.match(/^Radošās darbnīcas:[ \t]*([^\n]+)/m)?.[1] ?? "").split(/,\s*/).map((x) => x.trim()).filter(Boolean);
}
export function withWorkshopsLine(message: string | null | undefined, names: string[]): string {
  const clean = (message ?? "").replace(/\n*^Radošās darbnīcas:[^\n]*$/m, "").trim();
  return names.length ? [clean, `Radošās darbnīcas: ${names.join(", ")}`].filter(Boolean).join("\n\n") : clean;
}
/** No formas: atzīmētās darbnīcas + "cita" (ar komatu) */
export function workshopsFromForm(form: FormData): string[] {
  const picked = form.getAll("workshops").map((v) => String(v).trim());
  const other = String(form.get("workshops_other") ?? "").split(",").map((x) => x.trim());
  return [...new Set([...picked, ...other].filter(Boolean))].map((x) => x.slice(0, 80)).slice(0, 20);
}

/** Ziņojuma rindas, ko panelis pārvalda pats (labotās izmaksas, papildu pakalpojumi, kas vada) — ziņojuma labošanā tās nerāda */
const SYSTEM_LINE = /^(Izmaksas:|Papildu pakalpojumi:|Vada:|Arī piedalās:|Radošās darbnīcas:)/;
/** Ziņojums labošanai panelī — bez sistēmas rindām */
export const editableMessage = (message: string | null | undefined) =>
  (message ?? "")
    .split("\n")
    .filter((l) => !SYSTEM_LINE.test(l))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
/** Labotais ziņojums + saglabātās sistēmas rindas no iepriekšējā ziņojuma */
export function withEditedMessage(original: string | null | undefined, edited: string): string {
  const system = (original ?? "").split("\n").filter((l) => SYSTEM_LINE.test(l));
  return [edited.trim(), ...system].filter(Boolean).join("\n\n");
}
