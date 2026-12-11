import "server-only";
import type { AdminContext } from "./auth";
import type { CalendarEvent } from "./calendar";
import { absoluteUrl } from "./seo";

/**
 * Savienojums ar administratora Google kalendāru (Google Calendar API, OAuth).
 *
 * Kad savienojums ir izveidots (panelī poga "Savienot ar Google kalendāru"), apstiprinātas rezervācijas notikums
 * tiek ielikts tieši savienotā konta kalendārā — tā īpašnieks Google kalendārā var to brīvi labot (tekstu, laiku,
 * viesus), un izmaiņas Google pats nosūta viesiem. Ja savienojuma nav, notikumi aiziet kā līdz šim — ar .ics ielūgumu.
 *
 * Vides mainīgie (Vercel): GOOGLE_CLIENT_ID un GOOGLE_CLIENT_SECRET — no Google Cloud projekta
 * (sk. docs/google-kalendars.md). Atjaunošanas žetons glabājas tabulā `google_calendar`, ko var lasīt tikai administrators.
 */

const SCOPES = ["openid", "email", "https://www.googleapis.com/auth/calendar.events"];
const API = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
const TIME_ZONE = "Europe/Riga";

export const isGoogleConfigured = () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
export const googleRedirectUri = () => absoluteUrl("/api/google/callback");

/** Saite uz Google piekrišanas lapu */
export function googleAuthUrl(state: string): string {
  const q = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID ?? "",
    redirect_uri: googleRedirectUri(),
    response_type: "code",
    scope: SCOPES.join(" "),
    access_type: "offline",
    // Vienmēr prasa piekrišanu — tikai tad Google atdod atjaunošanas žetonu
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

/** Apmaina Google atgriezto kodu pret žetoniem; atgriež atjaunošanas žetonu un konta e-pastu */
export async function exchangeCode(code: string): Promise<{ refreshToken: string; email: string } | { error: string }> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      redirect_uri: googleRedirectUri(),
      grant_type: "authorization_code",
    }),
    signal: AbortSignal.timeout(10000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.refresh_token) return { error: data.error_description || data.error || "Google neatdeva atjaunošanas žetonu." };
  // E-pasts no id_token (JWT) vidējās daļas
  let email = "";
  try {
    email = JSON.parse(Buffer.from(String(data.id_token).split(".")[1], "base64url").toString("utf8")).email ?? "";
  } catch {}
  return { refreshToken: data.refresh_token, email };
}

type Connection = { email: string; refreshToken: string };

/** Savienotais konts (tikai administratoram — tabulu aizsargā RLS); null, ja savienojuma nav */
export async function googleConnection(db: AdminContext["db"]): Promise<Connection | null> {
  if (!isGoogleConfigured()) return null;
  const { data, error } = await db.from("google_calendar").select("email, refresh_token").eq("id", 1).maybeSingle();
  if (error || !data?.refresh_token) return null;
  return { email: data.email ?? "", refreshToken: data.refresh_token };
}

// Piekļuves žetons derīgs stundu — glabājam atmiņā, lai vairākiem notikumiem pēc kārtas nav jāprasa katru reizi
let cachedToken: { refreshToken: string; token: string; until: number } | null = null;

async function accessToken(refreshToken: string): Promise<string | null> {
  if (cachedToken && cachedToken.refreshToken === refreshToken && cachedToken.until > Date.now()) return cachedToken.token;
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      grant_type: "refresh_token",
    }),
    signal: AbortSignal.timeout(10000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    console.error("[google] access token", res.status, data.error);
    return null;
  }
  cachedToken = { refreshToken, token: data.access_token, until: Date.now() + ((data.expires_in ?? 3600) - 300) * 1000 };
  return data.access_token;
}

/** Notikuma ID Google kalendārā — nemainīgs pieteikumam (atkārtoti apstiprinot, tiek atjaunots tas pats notikums) */
const eventId = (bookingId: string) => `sd${bookingId.toLowerCase().replace(/[^0-9a-v]/g, "")}`;

/** "20261215T093000/20261215T103000" vai "20261215/20261216" → Google sākuma un beigu laiks */
function times(dates: string) {
  const [from, to] = dates.split("/");
  const iso = (v: string) => `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}`;
  if (from.includes("T")) {
    const dt = (v: string) => `${iso(v)}T${v.slice(9, 11)}:${v.slice(11, 13)}:00`;
    return { start: { dateTime: dt(from), timeZone: TIME_ZONE }, end: { dateTime: dt(to), timeZone: TIME_ZONE } };
  }
  return { start: { date: iso(from) }, end: { date: iso(to) } };
}

/**
 * Ieliek (vai atjauno) rezervācijas notikumu savienotajā Google kalendārā un nosūta ielūgumus viesiem.
 * Atgriež true, ja izdevās; false — tad jāsūta parastais .ics ielūgums.
 */
export async function upsertGoogleEvent(db: AdminContext["db"], bookingId: string, event: CalendarEvent, guests: string[], silent = false): Promise<boolean> {
  // silent — viesus pievieno bez e-pasta (notikums viņu Google kalendārā parādās tāpat)
  const updates = silent ? "none" : "all";
  const conn = await googleConnection(db);
  if (!conn) return false;
  const token = await accessToken(conn.refreshToken);
  if (!token) return false;

  const id = eventId(bookingId);
  const own = conn.email.toLowerCase();
  const body = {
    id,
    status: "confirmed",
    summary: event.text,
    description: event.details,
    location: event.location,
    ...times(event.dates),
    attendees: [...new Set(guests.map((g) => g.toLowerCase()))].filter((g) => g && g !== own).map((email) => ({ email })),
  };
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  try {
    let res = await fetch(`${API}?sendUpdates=${updates}`, { method: "POST", headers, body: JSON.stringify(body), signal: AbortSignal.timeout(10000) });
    // Notikums jau ir Google kalendārā — Vanesa to uztur pati (laiks, datums, viesi), sistēma to NEMAINA.
    // Vienīgais izņēmums: sistēmas pagaidu ieraksts "🆕 JAUNS" (jauns pieteikums), ko apstiprinot nomaina ar pilno informāciju.
    if (res.status === 409) {
      const existing = await fetch(`${API}/${id}`, { headers, signal: AbortSignal.timeout(10000) })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);
      if (!existing || existing.status === "cancelled" || !String(existing.summary ?? "").startsWith("🆕 JAUNS")) return true;
      const known = new Set(body.attendees.map((a) => a.email));
      const kept = ((existing?.attendees ?? []) as { email?: string }[])
        .filter((a) => a.email && !known.has(a.email.toLowerCase()) && a.email.toLowerCase() !== own)
        .map((a) => ({ email: a.email!.toLowerCase() }));
      const merged = { ...body, attendees: [...body.attendees, ...kept] };
      res = await fetch(`${API}/${id}?sendUpdates=${updates}`, { method: "PUT", headers, body: JSON.stringify(merged), signal: AbortSignal.timeout(10000) });
    }
    if (!res.ok) console.error("[google] event", res.status, await res.text());
    return res.ok;
  } catch (e) {
    console.error("[google] event failed", e);
    return false;
  }
}

/**
 * Esošam Google notikumam pievieno viesus (piem. animatori, kas atbildēja "Varu") — bez e-pasta:
 * notikums viņu Google kalendārā parādās, bet ielūguma e-pasts netiek sūtīts.
 * Neko citu notikumā nemaina (laiku, aprakstu un esošos viesus Vanesa uztur pati).
 * "missing" — notikuma Google kalendārā vēl nav; "failed" — savienojums nestrādā.
 */
export async function addGoogleGuests(db: AdminContext["db"], bookingId: string, emails: string[]): Promise<"added" | "missing" | "failed"> {
  const conn = await googleConnection(db);
  if (!conn) return "failed";
  const token = await accessToken(conn.refreshToken);
  if (!token) return "failed";
  const url = `${API}/${eventId(bookingId)}`;
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  try {
    const current = await fetch(url, { headers, signal: AbortSignal.timeout(10000) });
    if (current.status === 404 || current.status === 410) return "missing";
    if (!current.ok) {
      console.error("[google] guests get", current.status, await current.text());
      return "failed";
    }
    const ev = (await current.json()) as { status?: string; attendees?: { email?: string }[] };
    if (ev.status === "cancelled") return "missing";
    const own = conn.email.toLowerCase();
    const attendees = ev.attendees ?? [];
    const have = new Set(attendees.map((a) => (a.email ?? "").toLowerCase()));
    const added = [...new Set(emails.map((e) => e.toLowerCase()))].filter((e) => e && e !== own && !have.has(e));
    if (!added.length) return "added";
    const res = await fetch(`${url}?sendUpdates=none`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ attendees: [...attendees, ...added.map((email) => ({ email }))] }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      console.error("[google] guests patch", res.status, await res.text());
      return "failed";
    }
    return "added";
  } catch (e) {
    console.error("[google] guests failed", e);
    return "failed";
  }
}

/**
 * Atceļ rezervācijas notikumu savienotajā Google kalendārā: viesiem tas pazūd (saņem paziņojumu),
 * administratores kalendārā paliek kā "❌ ATCELTS" — dublējums, informācija nepazūd.
 * Atgriež: "deleted" — izdzēsts visiem; "gone" — jau bija izdzēsts; "missing" — Google kalendārā tāda notikuma nav
 * (piem. ielūgums agrāk aizgāja kā .ics e-pasts); "failed" — nav savienojuma vai kļūda.
 */
export async function cancelGoogleEvent(db: AdminContext["db"], bookingId: string): Promise<"deleted" | "gone" | "missing" | "failed"> {
  const conn = await googleConnection(db);
  if (!conn) return "failed";
  const token = await accessToken(conn.refreshToken);
  if (!token) return "failed";
  // Notikumu NEDZĒŠ — administratores kalendārā tas paliek ar atzīmi "ATCELTS" (dublējums), viesi tiek noņemti
  // (viņiem Google notikumu izņem un nosūta atcelšanu).
  try {
    const url = `${API}/${eventId(bookingId)}`;
    const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
    const current = await fetch(url, { headers, signal: AbortSignal.timeout(10000) });
    if (current.status === 404) return "missing";
    if (current.status === 410) return "gone";
    if (!current.ok) {
      console.error("[google] cancel get", current.status, await current.text());
      return "failed";
    }
    const ev = (await current.json()) as { summary?: string; status?: string };
    if (ev.status === "cancelled") return "gone";
    const summary = ev.summary?.startsWith("❌ ATCELTS") ? ev.summary : `❌ ATCELTS · ${ev.summary ?? ""}`;
    const res = await fetch(`${url}?sendUpdates=all`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ summary, attendees: [], colorId: "8", transparency: "transparent" }),
      signal: AbortSignal.timeout(10000),
    });
    if (res.ok) return "deleted";
    console.error("[google] cancel", res.status, await res.text());
    return "failed";
  } catch (e) {
    console.error("[google] cancel failed", e);
    return "failed";
  }
}

export type GoogleEvent = {
  id: string;
  title: string;
  /** YYYY-MM-DD */
  date: string;
  /** "14:00" vai "" (visas dienas notikums) */
  time: string;
  endTime: string;
  location: string;
  description: string;
  organizer: string;
  link: string;
};

/**
 * Savienotā Google kalendāra notikumi laika posmā (arī tie, kuros jūs ielūdza citi, piem. Kristīne).
 * Notikumi, ko izveidoja pati mājaslapa no pieteikumiem (ID sākas ar "sd"), netiek atgriezti — tie jau ir kalendārā kā rezervācijas.
 * null — nav savienojuma vai kļūda.
 */
export async function listGoogleEvents(db: AdminContext["db"], from: string, to: string): Promise<GoogleEvent[] | null> {
  const conn = await googleConnection(db);
  if (!conn) return null;
  const token = await accessToken(conn.refreshToken);
  if (!token) return null;
  const params = new URLSearchParams({
    timeMin: `${from}T00:00:00+02:00`,
    timeMax: `${to}T23:59:59+03:00`,
    singleEvents: "true",
    orderBy: "startTime",
    maxResults: "250",
    timeZone: "Europe/Riga",
  });
  try {
    const res = await fetch(`${API}?${params}`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(10000), cache: "no-store" });
    if (!res.ok) {
      console.error("[google] list", res.status, await res.text());
      return null;
    }
    const data = (await res.json()) as { items?: Record<string, unknown>[] };
    const rigaTime = (iso: string) => new Date(iso).toLocaleTimeString("lv-LV", { timeZone: "Europe/Riga", hour: "2-digit", minute: "2-digit" });
    const rigaDate = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Europe/Riga" });
    return (data.items ?? [])
      .filter((e) => e.status !== "cancelled" && !String(e.id ?? "").startsWith("sd"))
      .map((e) => {
        const start = (e.start ?? {}) as { date?: string; dateTime?: string };
        const end = (e.end ?? {}) as { date?: string; dateTime?: string };
        const organizer = (e.organizer ?? {}) as { email?: string; displayName?: string };
        return {
          id: String(e.id),
          title: String(e.summary ?? "(bez nosaukuma)"),
          date: start.dateTime ? rigaDate(start.dateTime) : (start.date ?? ""),
          time: start.dateTime ? rigaTime(start.dateTime) : "",
          endTime: end.dateTime ? rigaTime(end.dateTime) : "",
          location: String(e.location ?? ""),
          description: String(e.description ?? "").replace(/<[^>]+>/g, " ").slice(0, 2000),
          organizer: organizer.displayName || organizer.email || "",
          link: String(e.htmlLink ?? ""),
        };
      })
      .filter((e) => e.date >= from && e.date <= to);
  } catch (e) {
    console.error("[google] list failed", e);
    return null;
  }
}
