/**
 * E-pasta paziņojums par jaunu pieteikumu (caur Resend REST API — bez papildu bibliotēkām).
 *
 * Vides mainīgie:
 *   RESEND_API_KEY   — atslēga no resend.com (API Keys). Ja nav iestatīta, paziņojums netiek sūtīts.
 *   NOTIFY_EMAIL_PRIVATE   — kam sūtīt visus pieteikumus (noklusējums: smaidu.darbniica@gmail.com — Vanesa)
 *   NOTIFY_EMAIL           — nav obligāts: cita adrese uzņēmumu pieprasījumiem (ja nav — tie nāk uz to pašu adresi)
 *   NOTIFY_FROM      — sūtītājs; jābūt Resend apstiprinātā domēnā, piem. "Smaidu Darbnīca <pieteikumi@smaidudarbnica.lv>".
 *                      Kamēr domēns nav apstiprināts, der "onboarding@resend.dev" (sūta tikai uz Resend konta e-pastu).
 *
 * Kļūda e-pasta sūtīšanā nekad neaptur pieteikumu — tas jau ir saglabāts datubāzē un redzams panelī.
 */

import { fixedVenueAddress, needsHeadcount } from "./bookings";
import { isGroupProgram } from "@/lib/bookings";
import { calendarIcs, type CalendarEvent } from "./calendar";
import { dateWords } from "./dates";
import { VAT_NOTE, amountText, eur, type BookingCosts } from "./pricing";

type Row = Record<string, unknown>;

const escape = (v: unknown) =>
  String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

// E-pastu noformējums — lapas krāsās. E-pastos der tikai tabulas un stili pie elementa.
const INK = "#1a1816";
const SOFT = "#5e574f";
const BRAND = "#ffd54a";
const SURFACE = "#f3eee5";
const LINE = "#e6dfd3";

const eyebrow = (text: string) =>
  `<p style="margin:0 0 8px;font-size:11px;font-weight:bold;letter-spacing:1.5px;text-transform:uppercase;color:${SOFT}">${text}</p>`;
/** Tabula "etiķete — vērtība"; tukšās rindas izlaiž. Vērtības jau ir droši HTML. */
const facts = (rows: [string, string][]) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 24px">${rows
    .filter(([, v]) => v)
    .map(
      ([label, v]) =>
        `<tr><td style="width:150px;padding:9px 12px 9px 0;border-bottom:1px solid ${LINE};color:${SOFT};vertical-align:top">${label}</td><td style="padding:9px 0;border-bottom:1px solid ${LINE};font-weight:bold">${v}</td></tr>`,
    )
    .join("")}</table>`;
/** Izmaksu tabula ar kopsummu (tā pati, ko klients redz formā un saņem apstiprinājumā) */
const costTable = (costs: BookingCosts) => {
  const order = ["room", "program", "extra", "surcharge", "travel"];
  const lines = [...costs.lines].sort((x, y) => order.indexOf(x.kind) - order.indexOf(y.kind));
  return `${eyebrow("Izmaksas")}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 24px">${lines
    .map(
      (l) =>
        `<tr><td style="padding:10px 12px 10px 0;border-bottom:1px solid ${LINE}">${escape(
          l.kind === "program" ? `Izklaides programma “${l.label}”` : l.label,
        )}${l.kind === "program" && l.note ? `<br><span style="font-size:13px;color:${SOFT}">${escape(l.note)}</span>` : ""}</td><td style="padding:10px 0;border-bottom:1px solid ${LINE};text-align:right;vertical-align:top;white-space:nowrap;font-weight:bold">${
          amountText(l)
        }</td></tr>`,
    )
    .join("")}${
    // Kopsummu rāda tikai tad, ja rindas ir vairākas un visas cenas ir zināmas
    lines.length > 1 && costs.exact
      ? `<tr><td style="padding:12px 12px 0 0;font-size:17px;font-weight:bold">Kopā</td><td style="padding:12px 0 0;text-align:right;white-space:nowrap;font-size:17px;font-weight:bold">${eur(costs.total)}</td></tr>`
      : ""
  }${costs.plusVat ? `<tr><td colspan="2" style="padding:6px 0 0;font-size:13px;color:${SOFT}">${VAT_NOTE}</td></tr>` : ""}</table>`;
};
/** E-pasta rāmis: tumša galvene ar virsrakstu (otrais vārds dzeltenā uzlīmē), balts saturs */
const shell = (title: string, sticker: string, body: string) =>
  `<div style="margin:0;padding:24px 12px;background:${SURFACE};font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:${INK}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;border-collapse:separate">
<tr><td style="background:${INK};border-radius:20px 20px 0 0;padding:26px 32px 28px">
<p style="margin:0;font-size:26px;line-height:1.25;font-weight:bold;text-transform:uppercase;color:#ffffff">${title}<br><span style="display:inline-block;margin-top:4px;padding:2px 12px;border-radius:8px;background:${BRAND};color:${INK}">${sticker}</span></p>
</td></tr>
<tr><td style="background:#ffffff;border-radius:0 0 20px 20px;padding:28px 32px 30px">${body}</td></tr>
</table>
</div>`;

/**
 * Paziņojums komandai par jaunu pieteikumu — pilns pieteikums vienā e-pastā:
 * datums un laiks, programma, vieta, bērnu skaits, klienta kontakti, papildu informācija un izmaksas.
 * `info.title` — programmas vai pakalpojuma nosaukums, `info.time` — laika posms (piem. "14:00–17:00"),
 * `info.costs` — izmaksu kopsavilkums ballītēm un telpu nomai.
 */
export async function notifyNewBooking(row: Row, info: { title?: string; time?: string; costs?: BookingCosts | null } = {}) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return;

  const isBusiness = row.inquiry_type === "business";
  const text = (k: string) => (row[k] === null || row[k] === undefined || row[k] === "" ? "" : escape(row[k]));
  const who = (row.company_name as string) || (row.parent_name as string) || "Jauns pieteikums";
  const date = dateWords(row.event_date);
  const subject = `${isBusiness ? "Pieprasījums" : "Rezervācija"}: ${who}${date ? ` · ${date}` : ""}${info.time ? ` ${info.time}` : ""}`;
  const travelling = row.location === "Izbraukums";
  const venue = fixedVenueAddress(row.location as string | null);
  const place = isBusiness ? text("event_city") : travelling ? text("address") : venue ? escape(venue) : "Smaidu Darbnīca, Pasta iela 25, Tukums";
  const site = (process.env.NEXT_PUBLIC_SITE_URL || "https://www.smaidudarbnica.lv").replace(/\/$/, "");
  const phone = String(row.phone ?? "");
  const email = String(row.email ?? "");

  const body = `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin:0 0 26px"><tr><td style="background:${SURFACE};border-radius:14px;padding:18px 20px">
${eyebrow("Datums un laiks")}
<p style="margin:0;font-size:22px;line-height:1.3;font-weight:bold"><span style="white-space:nowrap">${date || "Datums nav norādīts"}</span>${
    info.time ? ` <span style="white-space:nowrap">plkst. ${escape(info.time)}</span>` : ""
  }</p>
${place ? `<p style="margin:6px 0 0;color:${SOFT}">${place}</p>` : ""}
</td></tr></table>
${eyebrow("Pieteikums")}
${facts([
  [isBusiness ? "Pakalpojums" : "Izklaides programma", info.title ? escape(info.title) : isBusiness ? "" : "Nebūs nepieciešama (tikai telpu noma)"],
  ["Norises vieta", isBusiness ? "" : travelling ? "Izbraukums" : venue ? text("location") : "Smaidu Darbnīcā"],
  ["Adrese", travelling ? text("address") : ""],
  ["Pasākuma veids", text("event_type")],
  ["Pilsēta / vieta", text("event_city")],
  ["Bērnu skaits", text("children_count")],
  [isGroupProgram(text("program")) ? "Bērnu vecums" : "Gaviļnieka vecums", text("child_age")],
  ["Dalībnieki", text("participants")],
  ["Budžets", text("budget_range")],
])}
${eyebrow("Klients")}
${facts([
  ["Vārds", text("parent_name")],
  ["Uzņēmums", text("company_name")],
  ["Amats", text("contact_role")],
  ["Telefons", phone ? `<a href="tel:${escape(phone.replace(/\s/g, ""))}" style="color:${INK}">${escape(phone)}</a>` : ""],
  ["E-pasts", email ? `<a href="mailto:${escape(email)}" style="color:${INK}">${escape(email)}</a>` : ""],
])}
${
  row.message
    ? `${eyebrow("Papildu informācija")}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin:0 0 24px"><tr><td style="border-left:4px solid ${BRAND};background:#fbf9f5;padding:14px 18px;white-space:pre-wrap">${text("message")}</td></tr></table>`
    : ""
}
${info.costs ? costTable(info.costs) : ""}
<p style="margin:6px 0 0"><a href="${site}/admin" style="display:inline-block;padding:12px 22px;border-radius:999px;background:${BRAND};color:${INK};font-weight:bold;text-decoration:none">Atvērt panelī un apstiprināt →</a></p>
<p style="margin:14px 0 0;font-size:13px;color:${SOFT}">Atbildot uz šo e-pastu, atbilde aizies klientam.</p>`;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: sender(),
        // Visi pieteikumi (uzņēmumu un privātie) nāk uz vienu adresi; ja vajag dalīt — iestatiet NOTIFY_EMAIL uzņēmumiem
        to: teamInbox((isBusiness && process.env.NOTIFY_EMAIL) || undefined),
        reply_to: email || defaultReplyTo(),
        subject,
        html: shell(isBusiness ? "Jauns" : "Jauna", isBusiness ? "pieprasījums" : "rezervācija", body),
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) console.error("[notify] Resend", res.status, await res.text());
  } catch (e) {
    console.error("[notify] failed", e);
  }
}

/** Sūtītāja adrese un tās e-pasta daļa (kalendāra ielūguma organizatoram) */
const sender = () => process.env.NOTIFY_FROM || "Smaidu Darbnīca <onboarding@resend.dev>";
/**
 * Sūtītāja adresei (pieteikumi@smaidudarbnica.lv) nav pastkastītes — ja e-pastam nav citas atbildes adreses,
 * atbilde aiziet uz rezervāciju Gmail (citādi atbildētājs saņem "Nepilnīga piegāde").
 */
const defaultReplyTo = () => process.env.NOTIFY_EMAIL_PRIVATE || "smaidu.darbniica@gmail.com";
/** Kristīne (priekšniece) — vienmēr informēta par visu: pieteikumi, komandas atbildes, atcelšanas, atsauksmes */
export const BOSS_EMAIL = "smaidu.darbnica@gmail.com";
/** Administratore + priekšniece (bez atkārtojumiem) */
const teamInbox = (primary?: string) => [...new Set([primary || process.env.NOTIFY_EMAIL_PRIVATE || "smaidu.darbniica@gmail.com", BOSS_EMAIL])];
/** Kopija (slēpta) administratorei un Kristīnei no katra klientam sūtītā e-pasta — lai Gmail redz, kas un kā aizgāja */
/**
 * Kopija administratorei un Kristīnei no klientam sūtītā e-pasta — ATSEVIŠĶS e-pasts (nevis slēptā kopija),
 * kurā visas saites ir izslēgtas: pogas "Apstiprinu" / "Atcelt" kopijā nedarbojas, lai nejauši neatceltu klienta rezervāciju.
 */
async function teamCopy(clientTo: string, subject: string, html: string) {
  const key = process.env.RESEND_API_KEY;
  const to = teamInbox().filter((e) => e.toLowerCase() !== clientTo.trim().toLowerCase());
  if (!key || !to.length) return;
  // Visas saites → parasts teksts (pogas izskatās tāpat, bet nekur neved)
  const safe = html.replace(/<a\b([^>]*)>/gi, (_m, attrs: string) => `<span${attrs.replace(/\shref="[^"]*"/gi, "")}>`).replace(/<\/a>/gi, "</span>");
  const banner = `<div style="margin:0;padding:12px 16px;background:#fde7ef;border-bottom:2px solid #db2777;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#831843"><b>KOPIJA</b> — šis e-pasts nosūtīts klientam ${escape(clientTo.trim())}. Pogas un saites kopijā nedarbojas.</div>`;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: sender(), to, reply_to: defaultReplyTo(), subject: `[Kopija] ${subject}`, html: banner + safe }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) console.error("[notify] Resend (kopija)", res.status, await res.text());
  } catch (e) {
    console.error("[notify] team copy failed", e);
  }
}

/**
 * E-pasts klientam, kad panelī pieteikuma statuss nomainīts uz "Apstiprināta".
 * Teksts — Smaidu Darbnīcas ierastais apstiprinājums: datums un laiks, izmaksas, lūgums paziņot par bērnu skaita
 * izmaiņām, ierašanās laiks, saite uz telpu nomas noteikumiem (tikai rezervācijām mūsu telpās), lūgums padalīties
 * ar fotogrāfijām, atcelšanas kārtība un logo.
 * Sūta tikai tad, ja klients formā norādījis e-pastu un ir iestatīts RESEND_API_KEY.
 * Lai e-pasti aizietu klientiem (ne tikai uz Resend konta adresi), NOTIFY_FROM jābūt apstiprinātā domēnā.
 */
export async function notifyClientConfirmed(
  row: Row,
  info: {
    /** Datums un laiks vienā rindā, piem. "5.09.2026. plkst. 14:00–17:00" */
    when: string;
    /** No cikiem gaidām klientu (15 min pirms sākuma) — tikai rezervācijām mūsu telpās ar laiku */
    arrival?: string;
    /** Norises vieta — tikai izbraukuma ballītēm un uzņēmumu pasākumiem */
    place?: string;
    /** Telefons atcelšanas SMS */
    smsPhone: string;
    replyTo: string;
    /** Izmaksu kopsavilkums (ballītēm un telpu nomai); uzņēmumu pieprasījumiem nav */
    costs?: BookingCosts | null;
    /** Saite uz telpu nomas noteikumiem — tikai rezervācijām mūsu telpās */
    rulesUrl?: string;
    /** Svarīgs brīdinājums no programmas apraksta (sadaļa "## Svarīgi"), piem. par kavēšanos */
    notice?: string;
    /** Logo attēla adrese (PNG uz tumša fona — galvenei) */
    logoUrl?: string;
    /** Saite, ar kuru klients apstiprina rezervāciju (poga "Apstiprinu rezervāciju"); ja nav — pogas nav */
    confirmUrl?: string;
    /** Kontakti e-pasta apakšā */
    footer?: { address: string; phone: string; email: string; site: string };
    /** Atjaunots apstiprinājums (pēc izmaiņām — datums, laiks u.c.) */
    updated?: boolean;
  },
) {
  const key = process.env.RESEND_API_KEY;
  const to = typeof row.email === "string" ? row.email.trim() : "";
  if (!key || !to) return;

  const isBusiness = row.inquiry_type === "business";
  const name = String(row.parent_name ?? "").trim().split(/\s+/)[0];

  // Noformējums — lapas krāsās (tumšā galvene ar logo, dzeltenie akcenti). E-pastos der tikai tabulas un stili pie elementa.
  const p = (html: string, style = "") => `<p style="margin:0 0 16px;${style}">${html}</p>`;
  // Rinda ar dzeltenu punktu (bērnu skaits, ierašanās laiks)
  const point = (html: string) =>
    `<tr><td style="width:22px;vertical-align:top;padding:0 0 10px"><span style="display:inline-block;width:10px;height:10px;margin-top:6px;border-radius:10px;background:${BRAND}"></span></td><td style="padding:0 0 10px">${html}</td></tr>`;

  // Izmaksas: vispirms telpu noma, tad programma un pārējais (kā ierastajā apstiprinājumā)
  const order = ["room", "program", "extra", "surcharge", "travel"];
  const costLines = info.costs ? [...info.costs.lines].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)) : [];
  const costs = info.costs
    ? `${eyebrow("Izmaksas")}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 24px">${costLines
        .map(
          (l) =>
            `<tr><td style="padding:10px 12px 10px 0;border-bottom:1px solid ${LINE}">${escape(
              l.kind === "program" ? `Izklaides programma “${l.label}”` : l.label,
            )}${l.kind === "program" && l.note ? `<br><span style="font-size:13px;color:${SOFT}">${escape(l.note)}</span>` : ""}</td><td style="padding:10px 0;border-bottom:1px solid ${LINE};text-align:right;vertical-align:top;white-space:nowrap;font-weight:bold">${amountText(l)}</td></tr>`,
        )
        .join("")}${
        // Kopsummu rāda tikai tad, ja rindas ir vairākas un visas cenas ir zināmas
        costLines.length > 1 && info.costs.exact
          ? `<tr><td style="padding:12px 12px 0 0;font-size:17px;font-weight:bold">Kopā</td><td style="padding:12px 0 0;text-align:right;white-space:nowrap;font-size:17px;font-weight:bold">${eur(info.costs.total)}</td></tr>`
          : ""
      }${info.costs.plusVat ? `<tr><td colspan="2" style="padding:6px 0 0;font-size:13px;color:${SOFT}">${VAT_NOTE}</td></tr>` : ""}</table>`
    : "";

  const points = [
    // Tikai programmām, kur bērnu skaits ietekmē cenu — ne telpu nomai vien un ne pārsteiguma tēlam
    needsHeadcount(row.program as string | null) ? point("Ja mainās bērnu skaits, lūdzam paziņot!") : "",
    info.arrival ? point(`Gaidīsim Jūs no plkst. <b>${escape(info.arrival)}</b>, lai būtu iespēja sagatavoties pasākumam!`) : "",
  ].join("");

  const footer = info.footer
    ? `<tr><td style="background:${INK};border-radius:0 0 20px 20px;padding:22px 32px;font-size:13px;line-height:1.7;color:#bdb6ab">
<span style="color:#ffffff;font-weight:bold">Smaidu Darbnīca</span><br>
${escape(info.footer.address)}<br>
<a href="tel:${escape(info.footer.phone.replace(/\s/g, ""))}" style="color:#bdb6ab;text-decoration:none">${escape(info.footer.phone)}</a> · <a href="mailto:${escape(info.footer.email)}" style="color:#bdb6ab;text-decoration:none">${escape(info.footer.email)}</a><br>
<a href="${info.footer.site}" style="color:${BRAND};text-decoration:none">${escape(info.footer.site.replace(/^https?:\/\//, ""))}</a>
</td></tr>`
    : "";

  const html = `<div style="margin:0;padding:24px 12px;background:${SURFACE};font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:${INK}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;border-collapse:separate">
<tr><td style="background:${INK};border-radius:20px 20px 0 0;padding:28px 32px 30px">
${info.logoUrl ? `<img src="${info.logoUrl}" alt="Smaidu Darbnīca" width="110" style="display:block;width:110px;height:auto;border:0;margin:0 0 22px">` : ""}
<p style="margin:0;font-size:28px;line-height:1.25;font-weight:bold;text-transform:uppercase;color:#ffffff">${
    info.updated ? "Rezervācija" : info.confirmUrl ? "Apstipriniet" : "Rezervācija"
  }<br><span style="display:inline-block;margin-top:4px;padding:2px 12px;border-radius:8px;background:${BRAND};color:${INK}">${
    info.updated ? "atjaunota" : info.confirmUrl ? "rezervāciju" : "apstiprināta"
  }</span></p>
</td></tr>
<tr><td style="background:#ffffff;padding:30px 32px 26px${footer ? "" : ";border-radius:0 0 20px 20px"}">
${p(`Sveiki${name ? `, ${escape(name)}` : ""}!`, "font-size:17px;font-weight:bold")}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin:0 0 26px"><tr><td style="background:${SURFACE};border-radius:14px;padding:18px 20px">
${eyebrow("Datums un laiks")}
<p style="margin:0;font-size:22px;line-height:1.3;font-weight:bold">${escape(info.when)
  // Datums un laiks katrs paliek vienā rindā (telefonā laiks pāriet jaunā rindā, nevis pārlūzt pa vidu)
  .split(" plkst. ")
  .map((part, i) => `<span style="white-space:nowrap">${i ? "plkst. " : ""}${part}</span>`)
  .join(" ")}</p>
${info.place ? `<p style="margin:6px 0 0;color:${SOFT}">${escape(info.place)}</p>` : ""}
</td></tr></table>
${
  info.confirmUrl
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin:0 0 28px"><tr><td style="background:${INK};border-radius:14px;padding:22px 20px;text-align:center">
<p style="margin:0 0 14px;color:#ffffff;font-size:16px">Lūdzu, apstipriniet rezervāciju, nospiežot pogu:</p>
<a href="${info.confirmUrl}" style="display:inline-block;padding:14px 28px;border-radius:999px;background:${BRAND};color:${INK};font-size:17px;font-weight:bold;text-decoration:none">Apstiprinu rezervāciju</a>
<p style="margin:16px 0 0;font-size:14px"><a href="${info.confirmUrl}&amp;atcelt=1" style="color:#ffffff;text-decoration:underline">Atcelt rezervāciju</a></p>
</td></tr></table>`
    : ""
}
${costs}
${points ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 14px">${points}</table>` : ""}
${
  info.notice
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin:0 0 22px"><tr><td style="background:${BRAND};border-radius:14px;padding:16px 18px"><b>Svarīgi!</b><br>${escape(info.notice).replace(/\n{2,}/g, "<br><br>")}</td></tr></table>`
    : ""
}
${
  info.rulesUrl
    ? `${p("Ar telpu nomas noteikumiem varat iepazīties šeit:", "margin-bottom:10px")}
<p style="margin:0 0 26px"><a href="${info.rulesUrl}" style="display:inline-block;padding:12px 22px;border-radius:999px;background:${BRAND};color:${INK};font-weight:bold;text-decoration:none">Telpu lietošanas noteikumi →</a></p>`
    : ""
}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin:0 0 22px"><tr><td style="border-left:4px solid ${BRAND};background:#fbf9f5;padding:14px 18px">
Ja ${isBusiness || row.company_name ? "pasākuma" : "ballītes"} laikā izdosies iemūžināt kādus skaistus mirkļus, būsim ļoti pateicīgi, ja varēsiet atsūtīt mums dažas fotogrāfijas. Ar Jūsu piekrišanu tās varētu publicēt mūsu sociālo tīklu lapās, lai iedvesmotu arī citus svinēt kopā ar mums.
</td></tr></table>
${p(`Atcelšanas gadījumā lūdzam sūtīt SMS uz tālr. <b>${escape(info.smsPhone)}</b>, norādot atcelšanas datumu un laiku.`, `font-size:14px;color:${SOFT};margin-bottom:24px`)}
<p style="margin:0;font-size:17px;font-weight:bold">Tiekamies, lai radītu smaidu!</p>
<p style="margin:4px 0 0">Smaidīgu dienu,<br><b>SMAIDU DARBNĪCA</b></p>
</td></tr>
${footer}
</table>
</div>`;

  const subject = info.updated
    ? "Rezervācija atjaunota — Smaidu Darbnīca"
    : info.confirmUrl
      ? "Lūdzu, apstipriniet rezervāciju — Smaidu Darbnīca"
      : "Rezervācija apstiprināta — Smaidu Darbnīca";
  await teamCopy(to, subject, html);
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: sender(),
        to: [to],
        reply_to: info.replyTo,
        subject,
        html,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) console.error("[notify] Resend (klientam)", res.status, await res.text());
  } catch (e) {
    console.error("[notify] client confirmation failed", e);
  }
}

/**
 * Kalendāra ielūgums komandai, kad pieteikums apstiprināts: e-pasts ar .ics pielikumu (METHOD:REQUEST).
 * Google kalendārs šādu ielūgumu ieliek saņēmēja kalendārā automātiski — ja sūtītājs saņēmējam ir zināms
 * (adrese ir kontaktos) vai Google kalendāra iestatījumos izvēlēts "Pievienot ielūgumus: no visiem".
 * `uid` — nemainīgs pieteikumam (atkārtots ielūgums atjauno to pašu notikumu, nevis veido jaunu).
 */
export async function sendCalendarInvite(event: CalendarEvent, attendees: string[], uid: string, cancel = false) {
  const key = process.env.RESEND_API_KEY;
  if (!key || attendees.length === 0) return;

  // cancel — atcelšana (METHOD:CANCEL ar to pašu UID): Google kalendārs notikumu izņem no saņēmēja kalendāra
  // Organizators — īsta pastkastīte: kad meitene kalendārā atbild "Jā", atbilde aiziet uz to
  // (sūtītājam pieteikumi@smaidudarbnica.lv pastkastītes nav — meitenēm atnāca "Ziņojums nav nosūtīts")
  const organizer = process.env.NOTIFY_EMAIL_PRIVATE || "smaidu.darbniica@gmail.com";
  const ics = calendarIcs(event, { uid, organizer, attendees, cancel });
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#1a1816">
<p style="font-size:18px;margin:0 0 12px"><b>${escape(event.text)}</b></p>
${event.location ? `<p style="margin:0 0 12px">${escape(event.location)}</p>` : ""}
<p style="white-space:pre-wrap;margin:0">${escape(event.details)}</p>
<p style="margin-top:20px;font-size:13px;color:#7a7268">${cancel ? "Rezervācija atcelta — notikums tiek izņemts no Google kalendāra automātiski." : "Apstiprināta rezervācija — notikums pielikumā tiek pievienots Google kalendāram automātiski."}</p>
</div>`;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: sender(),
        to: attendees,
        // Sūtītāja adresei nav pastkastītes — atbildes uz šo e-pastu nāk uz rezervāciju e-pastu
        reply_to: process.env.NOTIFY_EMAIL_PRIVATE || "smaidu.darbniica@gmail.com",
        subject: `${cancel ? "Atcelts" : "Kalendārs"}: ${event.text}`,
        html,
        attachments: [
          {
            filename: "invite.ics",
            content: Buffer.from(ics, "utf-8").toString("base64"),
            content_type: `text/calendar; charset=utf-8; method=${cancel ? "CANCEL" : "REQUEST"}`,
          },
        ],
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) console.error("[notify] Resend (kalendārs)", res.status, await res.text());
  } catch (e) {
    console.error("[notify] calendar invite failed", e);
  }
}

/** Īss paziņojums komandai (tas pats rāmis kā pārējiem e-pastiem) ar pogu uz paneli */
async function notifyTeam(subject: string, title: string, sticker: string, body: string, replyTo?: string, to?: string, link = "/admin/kalendars") {
  const key = process.env.RESEND_API_KEY;
  if (!key) return;
  const site = (process.env.NEXT_PUBLIC_SITE_URL || "https://www.smaidudarbnica.lv").replace(/\/$/, "");
  const html = shell(
    title,
    sticker,
    `${body}
<p style="margin:22px 0 0"><a href="${site}${link}" style="display:inline-block;padding:12px 22px;border-radius:999px;background:${BRAND};color:${INK};font-weight:bold;text-decoration:none">Atvērt paneli →</a></p>`,
  );
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: sender(),
        to: to ? [to] : teamInbox(),
        reply_to: replyTo || defaultReplyTo(),
        subject,
        html,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) console.error("[notify] Resend (komandai)", res.status, await res.text());
  } catch (e) {
    console.error("[notify] team notification failed", e);
  }
}

/** Klients nospieda "Apstiprinu rezervāciju" — paziņojums komandai */
export function notifyClientAccepted(info: { name: string; when: string; title: string; place: string }) {
  return notifyTeam(
    `Klients apstiprināja: ${info.name || "rezervācija"} · ${info.when}`,
    "Klients",
    "apstiprināja",
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin:0 0 22px"><tr><td style="background:${SURFACE};border-radius:14px;padding:18px 20px">
${eyebrow("Datums un laiks")}
<p style="margin:0;font-size:22px;line-height:1.3;font-weight:bold">${escape(info.when)}</p>
${info.place ? `<p style="margin:6px 0 0;color:${SOFT}">${escape(info.place)}</p>` : ""}
</td></tr></table>
${facts([
  ["Klients", escape(info.name)],
  ["Izklaides programma", escape(info.title)],
])}`,
  );
}

/** Klients savā lapā nospieda "Atcelt rezervāciju" — paziņojums komandai (laiks formā atkal ir brīvs) */
export function notifyClientCancelled(info: { name: string; when: string; title: string; place: string }) {
  return notifyTeam(
    `Klients ATCĒLA: ${info.name || "rezervācija"} · ${info.when}`,
    "Klients",
    "atcēla",
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin:0 0 22px"><tr><td style="background:${SURFACE};border-radius:14px;padding:18px 20px">
${eyebrow("Datums un laiks")}
<p style="margin:0;font-size:22px;line-height:1.3;font-weight:bold">${escape(info.when)}</p>
${info.place ? `<p style="margin:6px 0 0;color:${SOFT}">${escape(info.place)}</p>` : ""}
</td></tr></table>
${facts([
  ["Klients", escape(info.name)],
  ["Izklaides programma", escape(info.title)],
])}
<p style="margin:0">Rezervācijas statuss panelī ir nomainīts uz “Atcelta”, un laiks rezervācijas formā atkal ir brīvs. <b>Notikums Google kalendārā jāizdzēš ar roku.</b></p>`,
  );
}

/**
 * Atgādinājums komandai: klienti, kas 3 dienu laikā nav apstiprinājuši rezervāciju.
 * `dates` — pasākumu datumi (bez klientu datiem); panelī pie šīm rezervācijām ir pogas "WhatsApp" un "SMS".
 */
export function notifyUnconfirmed(dates: string[], emailed = false) {
  const list = dates.map((d) => `<li>${escape(dateWords(d) || "datums nav norādīts")}</li>`).join("");
  return notifyTeam(
    `Nav apstiprināts: ${dates.length} ${dates.length === 1 ? "rezervācija" : "rezervācijas"}`,
    "Klients nav",
    "apstiprinājis",
    `<p style="margin:0 0 12px">Šīm rezervācijām apstiprinājuma e-pasts nosūtīts pirms vairāk nekā 3 dienām, bet klients to vēl nav apstiprinājis:</p>
<ul style="margin:0 0 16px;padding-left:20px;font-weight:bold">${list}</ul>
<p style="margin:0">${emailed ? "Klientam automātiski nosūtīts atgādinājums e-pastā. " : ""}Ja vajag, panelī pie katras ir pogas <b>WhatsApp</b> un <b>SMS</b> — tās atver ziņu ar jau uzrakstītu tekstu un apstiprināšanas saiti.</p>`,
  );
}

/**
 * Atteikums klientam (panelī "Atteikt pieteikumu"): pieklājīgs e-pasts, ka izvēlētajā laikā nevaram uzņemt / nodrošināt programmu.
 * Atgriež true, ja e-pasts nosūtīts.
 */
export async function notifyClientRejected(info: {
  to: string;
  name: string;
  subject: string;
  paragraphs: string[];
  replyTo: string;
  logoUrl?: string;
  footer: { address: string; phone: string; email: string; site: string };
}): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  if (!key || !info.to.trim()) return false;
  const first = info.name.trim().split(/\s+/)[0];
  const p = (html: string, style = "") => `<p style="margin:0 0 16px;${style}">${html}</p>`;
  const html = `<div style="margin:0;padding:24px 12px;background:${SURFACE};font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:${INK}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;border-collapse:separate">
<tr><td style="background:${INK};border-radius:20px 20px 0 0;padding:28px 32px 30px">
${info.logoUrl ? `<img src="${info.logoUrl}" alt="Smaidu Darbnīca" width="110" style="display:block;width:110px;height:auto;border:0;margin:0 0 22px">` : ""}
<p style="margin:0;font-size:26px;line-height:1.25;font-weight:bold;text-transform:uppercase;color:#ffffff">Par jūsu<br><span style="display:inline-block;margin-top:4px;padding:2px 12px;border-radius:8px;background:${BRAND};color:${INK}">pieteikumu</span></p>
</td></tr>
<tr><td style="background:#ffffff;padding:30px 32px 26px">
${p(`Sveiki${first ? `, ${escape(first)}` : ""}!`, "font-size:17px;font-weight:bold")}
${info.paragraphs.map((t) => p(escape(t))).join("\n")}
<p style="margin:0">Ar cieņu,<br><b>Smaidu Darbnīca</b></p>
</td></tr>
<tr><td style="background:${INK};border-radius:0 0 20px 20px;padding:22px 32px;font-size:13px;line-height:1.7;color:#bdb6ab">
<span style="color:#ffffff;font-weight:bold">Smaidu Darbnīca</span><br>
${escape(info.footer.address)}<br>
<a href="tel:${escape(info.footer.phone.replace(/\s/g, ""))}" style="color:#bdb6ab;text-decoration:none">${escape(info.footer.phone)}</a> · <a href="mailto:${escape(info.footer.email)}" style="color:#bdb6ab;text-decoration:none">${escape(info.footer.email)}</a><br>
<a href="${info.footer.site}" style="color:${BRAND};text-decoration:none">${escape(info.footer.site.replace(/^https?:\/\//, ""))}</a>
</td></tr>
</table>
</div>`;
  await teamCopy(info.to, info.subject, html);
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: sender(), to: [info.to.trim()], reply_to: info.replyTo, subject: info.subject, html }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      console.error("[notify] Resend (atteikums)", res.status, await res.text());
      return false;
    }
    return true;
  } catch (e) {
    console.error("[notify] rejection failed", e);
    return false;
  }
}

/**
 * Atsauksmes pieprasījums klientam (panelī poga "Pieprasīt atsauksmi"): e-pasts ar pogu uz Google atsauksmēm.
 * Teksti — lib/review.ts (telpu nomai un izklaides programmai atšķirīgi). Atgriež true, ja e-pasts nosūtīts.
 */
export async function notifyReviewRequest(info: {
  to: string;
  name: string;
  subject: string;
  paragraphs: string[];
  url: string;
  replyTo: string;
  logoUrl?: string;
  footer: { address: string; phone: string; email: string; site: string };
}): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  if (!key || !info.to.trim()) return false;
  const first = info.name.trim().split(/\s+/)[0];
  const p = (html: string, style = "") => `<p style="margin:0 0 16px;${style}">${html}</p>`;

  const html = `<div style="margin:0;padding:24px 12px;background:${SURFACE};font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:${INK}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;border-collapse:separate">
<tr><td style="background:${INK};border-radius:20px 20px 0 0;padding:28px 32px 30px">
${info.logoUrl ? `<img src="${info.logoUrl}" alt="Smaidu Darbnīca" width="110" style="display:block;width:110px;height:auto;border:0;margin:0 0 22px">` : ""}
<p style="margin:0;font-size:28px;line-height:1.25;font-weight:bold;text-transform:uppercase;color:#ffffff">Paldies, ka<br><span style="display:inline-block;margin-top:4px;padding:2px 12px;border-radius:8px;background:${BRAND};color:${INK}">svinējāt ar mums</span></p>
</td></tr>
<tr><td style="background:#ffffff;padding:30px 32px 26px">
${p(`Sveiki${first ? `, ${escape(first)}` : ""}! 🌿`, "font-size:17px;font-weight:bold")}
${info.paragraphs.map((t) => p(escape(t))).join("\n")}
<p style="margin:8px 0 26px"><a href="${escape(info.url)}" style="display:inline-block;padding:14px 26px;border-radius:999px;background:${BRAND};color:${INK};font-weight:bold;text-decoration:none">★ Atstāt atsauksmi</a></p>
<p style="margin:0;font-size:17px;font-weight:bold">Paldies par Jūsu laiku!</p>
<p style="margin:4px 0 0"><b>Smaidu Darbnīca</b> ✨</p>
</td></tr>
<tr><td style="background:${INK};border-radius:0 0 20px 20px;padding:22px 32px;font-size:13px;line-height:1.7;color:#bdb6ab">
<span style="color:#ffffff;font-weight:bold">Smaidu Darbnīca</span><br>
${escape(info.footer.address)}<br>
<a href="tel:${escape(info.footer.phone.replace(/\s/g, ""))}" style="color:#bdb6ab;text-decoration:none">${escape(info.footer.phone)}</a> · <a href="mailto:${escape(info.footer.email)}" style="color:#bdb6ab;text-decoration:none">${escape(info.footer.email)}</a><br>
<a href="${info.footer.site}" style="color:${BRAND};text-decoration:none">${escape(info.footer.site.replace(/^https?:\/\//, ""))}</a>
</td></tr>
</table>
</div>`;

  await teamCopy(info.to, info.subject, html);
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: sender(), to: [info.to.trim()], reply_to: info.replyTo, subject: info.subject, html }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      console.error("[notify] Resend (atsauksme)", res.status, await res.text());
      return false;
    }
    return true;
  } catch (e) {
    console.error("[notify] review request failed", e);
    return false;
  }
}

/** Paziņojums komandai par jaunu atsauksmi no mājaslapas formas (tā vēl nav publicēta — jāpārskata panelī) */
export async function notifyNewTestimonial(t: { author: string; event: string; rating: number; text: string }) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return;
  const site = (process.env.NEXT_PUBLIC_SITE_URL || "https://www.smaidudarbnica.lv").replace(/\/$/, "");
  const stars = t.rating ? `${"★".repeat(t.rating)}${"☆".repeat(5 - t.rating)}` : "";
  const body = `${eyebrow("Atsauksme")}
${stars ? `<p style="margin:0 0 8px;font-size:22px;color:#e0a800;letter-spacing:2px">${stars}</p>` : ""}
<p style="margin:0 0 18px;font-size:17px;line-height:1.6">“${escape(t.text)}”</p>
${facts([
  ["Vārds", escape(t.author)],
  ["Pasākums", escape(t.event)],
])}
<p style="margin:22px 0 0"><a href="${site}/admin/atsauksmes" style="display:inline-block;padding:12px 22px;border-radius:999px;background:${BRAND};color:${INK};font-weight:bold;text-decoration:none">Pārskatīt un publicēt</a></p>`;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: sender(),
        to: teamInbox(),
        reply_to: defaultReplyTo(),
        subject: `Jauna atsauksme: ${t.author}${stars ? ` ${stars}` : ""}`,
        html: shell("Jauna", "atsauksme", body),
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) console.error("[notify] Resend (jauna atsauksme)", res.status, await res.text());
  } catch (e) {
    console.error("[notify] testimonial failed", e);
  }
}


/** Komandas loceklis pievienots pasākumam — jautājums, vai var piedalīties (poga uz paneli) */
export function notifyStaffAssigned(info: { to: string; name: string; when: string; title: string; place: string; bookingId: string }) {
  return notifyTeam(
    `Vai vari piedalīties? ${info.title} · ${info.when}`,
    "Vai vari",
    "piedalīties?",
    `<p style="margin:0 0 16px">Sveika, ${escape(info.name)}! Tevi pievienoja pasākumam:</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin:0 0 18px"><tr><td style="background:${SURFACE};border-radius:14px;padding:18px 20px">
${eyebrow("Datums un laiks")}
<p style="margin:0;font-size:22px;line-height:1.3;font-weight:bold">${escape(info.when)}</p>
<p style="margin:6px 0 0;font-weight:bold">${escape(info.title)}</p>
${info.place ? `<p style="margin:4px 0 0;color:${SOFT}">${escape(info.place)}</p>` : ""}
</td></tr></table>
<p style="margin:0">Atver paneli un atbildi <b>“Varu”</b> vai <b>“Nevaru”</b>.</p>`,
    undefined,
    info.to,
    `/admin/kalendars?atbildet=${info.bookingId}`,
  );
}

/** Komandas loceklis atbildēja "Nevaru" — paziņojums administratorei */
export function notifyStaffDeclined(info: { name: string; when: string; title: string; bookingId: string }) {
  return notifyTeam(
    `${info.name} nevar piedalīties: ${info.title} · ${info.when}`,
    "Jāmeklē",
    "aizvietotājs",
    `<p style="margin:0 0 16px"><b>${escape(info.name)}</b> atbildēja, ka <b style="color:#b91c1c">nevar piedalīties</b>:</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin:0 0 18px"><tr><td style="background:${SURFACE};border-radius:14px;padding:18px 20px">
<p style="margin:0;font-size:20px;line-height:1.3;font-weight:bold">${escape(info.when)}</p>
<p style="margin:6px 0 0">${escape(info.title)}</p>
</td></tr></table>`,
    undefined,
    undefined,
    `/admin/kalendars`,
  );
}

/** Visas pievienotās atbildēja "Varu" — administratorei: var apstiprināt klientam */
export function notifyStaffReady(info: { when: string; title: string }) {
  return notifyTeam(
    `Komanda gatava: ${info.title} · ${info.when}`,
    "Komanda",
    "gatava",
    `<p style="margin:0 0 16px">Visas pievienotās atbildēja <b>“Varu”</b>:</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin:0 0 18px"><tr><td style="background:${SURFACE};border-radius:14px;padding:18px 20px">
<p style="margin:0;font-size:20px;line-height:1.3;font-weight:bold">${escape(info.when)}</p>
<p style="margin:6px 0 0">${escape(info.title)}</p>
</td></tr></table>
<p style="margin:0">Atver kalendāru un nospied <b>“Apstiprināt un nosūtīt klientam”</b>.</p>`,
  );
}

/**
 * Atgādinājums klientam (automātiski, ja 3 dienas pēc apstiprinājuma e-pasta klients nav apstiprinājis):
 * īss e-pasts ar pogām "Apstiprinu rezervāciju" / "Atcelt rezervāciju". Atgriež true, ja nosūtīts.
 */
export async function notifyClientReminder(info: {
  to: string;
  name: string;
  when: string;
  confirmUrl: string;
  replyTo: string;
  logoUrl?: string;
  footer: { address: string; phone: string; email: string; site: string };
}): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  if (!key || !info.to.trim()) return false;
  const first = info.name.trim().split(/\s+/)[0];
  const p = (html: string, style = "") => `<p style="margin:0 0 16px;${style}">${html}</p>`;
  const html = `<div style="margin:0;padding:24px 12px;background:${SURFACE};font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:${INK}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;border-collapse:separate">
<tr><td style="background:${INK};border-radius:20px 20px 0 0;padding:28px 32px 30px">
${info.logoUrl ? `<img src="${info.logoUrl}" alt="Smaidu Darbnīca" width="110" style="display:block;width:110px;height:auto;border:0;margin:0 0 22px">` : ""}
<p style="margin:0;font-size:26px;line-height:1.25;font-weight:bold;text-transform:uppercase;color:#ffffff">Atgādinājums<br><span style="display:inline-block;margin-top:4px;padding:2px 12px;border-radius:8px;background:${BRAND};color:${INK}">rezervācija</span></p>
</td></tr>
<tr><td style="background:#ffffff;padding:30px 32px 26px">
${p(`Sveiki${first ? `, ${escape(first)}` : ""}!`, "font-size:17px;font-weight:bold")}
${p(`Atgādinām, ka Jūsu rezervācija <b>${escape(info.when)}</b> vēl gaida apstiprinājumu.`)}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin:0 0 24px"><tr><td style="background:${INK};border-radius:14px;padding:22px 20px;text-align:center">
<p style="margin:0 0 14px;color:#ffffff;font-size:16px">Lūdzu, apstipriniet rezervāciju, nospiežot pogu:</p>
<a href="${info.confirmUrl}" style="display:inline-block;padding:14px 28px;border-radius:999px;background:${BRAND};color:${INK};font-size:17px;font-weight:bold;text-decoration:none">Apstiprinu rezervāciju</a>
<p style="margin:16px 0 0;font-size:14px"><a href="${info.confirmUrl}&amp;atcelt=1" style="color:#ffffff;text-decoration:underline">Atcelt rezervāciju</a></p>
</td></tr></table>
${p("Ja plāni mainījušies vai ir jautājumi — vienkārši atbildiet uz šo e-pastu.")}
<p style="margin:0">Paldies, un uz tikšanos!<br><b>Smaidu Darbnīca</b></p>
</td></tr>
<tr><td style="background:${INK};border-radius:0 0 20px 20px;padding:22px 32px;font-size:13px;line-height:1.7;color:#bdb6ab">
<span style="color:#ffffff;font-weight:bold">Smaidu Darbnīca</span><br>
${escape(info.footer.address)}<br>
<a href="tel:${escape(info.footer.phone.replace(/\s/g, ""))}" style="color:#bdb6ab;text-decoration:none">${escape(info.footer.phone)}</a> · <a href="mailto:${escape(info.footer.email)}" style="color:#bdb6ab;text-decoration:none">${escape(info.footer.email)}</a><br>
<a href="${info.footer.site}" style="color:${BRAND};text-decoration:none">${escape(info.footer.site.replace(/^https?:\/\//, ""))}</a>
</td></tr>
</table>
</div>`;
  await teamCopy(info.to, "Atgādinājums: lūdzu, apstipriniet rezervāciju — Smaidu Darbnīca", html);
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: sender(),
        to: [info.to.trim()],
        reply_to: info.replyTo,
        subject: "Atgādinājums: lūdzu, apstipriniet rezervāciju — Smaidu Darbnīca",
        html,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      console.error("[notify] Resend (atgādinājums)", res.status, await res.text());
      return false;
    }
    return true;
  } catch (e) {
    console.error("[notify] reminder failed", e);
    return false;
  }
}

/** Atgādinājums komandas loceklim pirms pasākuma (ja telefonā nav ieslēgti paziņojumi) */
export function notifyStaffReminder(info: { to: string; name: string; headline: string; title: string; when: string; place: string }) {
  return notifyTeam(
    `${info.headline}: ${info.title} · ${info.when}`,
    "Atgādinājums",
    info.headline.toLowerCase(),
    `<p style="margin:0 0 16px">Sveika, ${escape(info.name)}! ${info.headline === "Šodien" ? "Šodien tev ir pasākums:" : info.headline === "Rīt" ? "Rīt tev ir pasākums:" : `${escape(info.headline)} sākas pasākums:`}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin:0 0 18px"><tr><td style="background:${SURFACE};border-radius:14px;padding:18px 20px">
<p style="margin:0;font-size:22px;line-height:1.3;font-weight:bold">${escape(info.when)}</p>
<p style="margin:6px 0 0;font-weight:bold">${escape(info.title)}</p>
${info.place ? `<p style="margin:4px 0 0;color:${SOFT}">${escape(info.place)}</p>` : ""}
</td></tr></table>`,
    undefined,
    info.to,
  );
}

/** Algas nosūtītas — paziņojums komandas loceklim (poga uz "Mana alga") */
export function notifyPayrollReady(info: { to: string; name: string; monthLabel: string; month: string }) {
  return notifyTeam(
    `Alga par ${info.monthLabel} ir klāt`,
    "Alga",
    "ir klāt",
    `<p style="margin:0 0 16px">Sveika, ${escape(info.name)}!</p>
<p style="margin:0">Alga par <b>${escape(info.monthLabel)}</b> ir aprēķināta un pārskaitīta. Panelī sadaļā <b>“Mana alga”</b> vari redzēt, par kuriem pasākumiem un cik.</p>`,
    undefined,
    info.to,
    `/admin/mana-alga?m=${info.month}`,
  );
}
