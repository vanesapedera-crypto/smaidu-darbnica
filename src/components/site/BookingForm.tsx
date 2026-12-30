"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "@/components/site/Link";
import { Car, CircleCheck, Clock, DoorOpen, LoaderCircle, MapPin, Send } from "lucide-react";
import {
  FULLY_BOOKED_TEXT,
  allowedDates,
  programPlusVat,
  DAY_FULL_TEXT,
  WINDOW_TAKEN_TEXT,
  dayRuleLines,
  dayWindows,
  freeVariantsAt,
  sameVariant,
  freeWindows,
  hasDayRules,
  isDayFull,
  outsideWindowsText,
  variantNotFreeText,
  windowsAt,
  SLOT_TAKEN_TEXT,
  WEEKDAY_HINT,
  WEEKDAY_TEXT,
  allowedWeekdays,
  fullyBookedDates,
  isFullyBooked,
  isWeekdayBlocked,
  needsHeadcount,
  programSlots,
} from "@/lib/bookings";
import { dateWords } from "@/lib/dates";
import { isOptimizable } from "@/lib/images";
import { cn } from "@/lib/utils";
import type { PriceGroup } from "@/lib/content/types";
import {
  VAT_NOTE,
  VENUE_SLOTS,
  estimateProgramPrice,
  eur,
  extraPrice,
  fromPrice,
  priceVariants,
  venuePrice,
  type BookingPrices,
  type Extra,
} from "@/lib/pricing";
import { buttonClass } from "./ui";
import { Field, Honeypot, inputClass } from "./form";
import { PRICE_UNKNOWN_TEXT } from "@/lib/pricing";
import TimeSelect from "./TimeSelect";
import { useLocaleTag, useT } from "@/components/site/LocaleProvider";

type Program = { slug: string; title: string; image?: string; pricing: PriceGroup[]; note?: string; extras?: Extra[]; smallMax?: number };

type TravelQuote = { address: string; oneWayKm: number; roundTripKm: number; cost: number; rate: number };
type TravelState =
  | { status: "idle" }
  | { status: "loading"; address: string }
  | { status: "ok"; address: string; quote: TravelQuote }
  | { status: "error"; address: string; error: string };

const LOCATIONS = { studio: "Smaidu Darbnīcā", travel: "Izbraukums" } as const;
/** Izvēle "Nebūs nepieciešama" programmu sarakstā — tikai telpu noma, bez izklaides programmas */
const NO_PROGRAM = "none";

const initial = {
  companyName: "",
  parentName: "",
  phone: "",
  email: "",
  program: "",
  childrenCount: "",
  /** Gaviļnieka vecums; iestāžu un grupu formās — bērnu vecums */
  childAge: "",
  /** Ballītēm — visu bērnu vecums (serveris to pieraksta ziņojuma rindā "Bērnu vecums: …") */
  childrenAge: "",
  eventDate: "",
  eventTime: "",
  location: LOCATIONS.studio as string,
  address: "",
  acceptTravelFee: false,
  message: "",
  consent: false,
};

/**
 * Bērnu ballītes rezervācijas forma (privātpersonām).
 * Pārveidota no iepriekšējās versijas: tie paši lauki un `bookings` tabula,
 * bet cena tiek aprēķināta no programmas cenrāža (lib/pricing.ts).
 *
 * `institution` — forma vienai noteiktai izbraukuma programmai iestādei (piem. "Ziemassvētki bērnudārzā"):
 * programma (`defaultProgram`) un norises vieta nav jāizvēlas, papildus jānorāda iestādes nosaukums,
 * cena ir bez PVN un izbraukuma piemaksu nepiemēro (tāpat rēķina serveris — sk. bookingCosts).
 * `venue` — programma notiek noteiktā vietā (piem. “Pilsētas māja” Dobelē, sk. FIXED_VENUES): norises vietu neizvēlas,
 * adrese un ceļa izdevumi nav vajadzīgi, telpu nomas nav, laiks — brīvi izvēlams.
 * `choice` — obligāta izvēle no vairākām iespējām (piem. virtuļi vai vafeles); pieteikumā tā ir ziņojuma rindā "<label>: <izvēle>".
 */
export default function BookingForm({
  programs,
  prices,
  defaultProgram = "",
  institution,
  notice,
  venue,
  choice,
  characters = [],
}: {
  programs: Program[];
  /** Telpu nomas un izbraukuma cenas no paneļa */
  prices: BookingPrices;
  defaultProgram?: string;
  /** Iestādes forma: lauku nosaukumi (piem. "Bērnudārza nosaukums", "Bērnudārza adrese") */
  institution?: { nameLabel: string; addressLabel: string; plusVat?: boolean; ticketLabel?: string };
  /** Svarīgs brīdinājums zem datuma un laika (piem. par kavēšanos); rindkopas atdala tukša rinda */
  notice?: string;
  /** Noteikta norises vieta (nosaukums tiek saglabāts kā pieteikuma norises vieta) */
  venue?: { name: string; address: string; hours?: number };
  /** Obligāta izvēle, piem. { label: "Gardā aktivitāte", options: ["Virtuļu pagatavošana", "Svētku vafeļu pagatavošana"] } */
  choice?: { label: string; title?: string; options: string[] };
  /** Programmai "Pārsteiguma tēls" — pieejamie tēli ar bildēm (no paneļa: Iestatījumi → Izklaides programmas → Pārsteiguma tēli) */
  characters?: { name: string; image: string }[];
}) {
  const t = useT();
  const tag = useLocaleTag();
  // Kļūdu teksti klienta valodā (pārbaude formā un servera atbilde)
  const tErrors = (e: Record<string, string>) => Object.fromEntries(Object.entries(e).map(([k, v]) => [k, v ? t(v) : v]));
  // Sākuma stāvoklis: iestādes formā programma un izbraukums ir noteikti jau iepriekš
  const start = {
    ...initial,
    program: defaultProgram,
    ...(venue ? { location: venue.name } : institution ? { location: LOCATIONS.travel as string } : {}),
  };
  const [form, setForm] = useState(start);
  const [website, setWebsite] = useState("");
  const [startedAt] = useState(() => Date.now());
  const [today] = useState(() => new Date().toISOString().slice(0, 10));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [message, setMessage] = useState("");
  const [travel, setTravel] = useState<TravelState>({ status: "idle" });
  // Telpu nomas aizņemtie laiki izvēlētajā datumā (no /api/availability)
  const [booked, setBooked] = useState<{ date: string; times: string[] }>({ date: "", times: [] });
  // Atzīmētās papildu iespējas (pēc nosaukuma); mainot programmu, izvēle tiek notīrīta
  const [extras, setExtras] = useState<string[]>([]);
  // Izvēlētais programmas variants (cenu grupas nosaukums), ja programmai tādi ir — piem. sejas apgleznošana ar vai bez tetovējumiem
  const [variantChoice, setVariantChoice] = useState("");
  // Obligātā izvēle (piem. virtuļi vai vafeles), ja formai tāda ir
  const [picked, setPicked] = useState("");
  // Izvēlētais pārsteiguma tēls (tikai programmai "Pārsteiguma tēls")
  const [character, setCharacter] = useState("");

  const inStudio = form.location === LOCATIONS.studio;
  // Izbraukums — klienta adresē (ar ceļa izdevumiem); noteiktā vietā (venue) nav ne telpu nomas, ne ceļa izdevumu
  const travelling = form.location === LOCATIONS.travel;
  const program = programs.find((p) => p.slug === form.program);
  const showCharacters = program?.slug === "parsteiguma-tels" && characters.length > 0;
  // Bērnu skaits un vecums ir obligāti tikai programmām, kur tas ietekmē cenu (ne telpu nomai vien, ne pārsteiguma tēlam)
  const headcount = needsHeadcount(program?.slug);
  // Programmai pilnībā aizņemtie datumi (sk. FULLY_BOOKED_DATES): rezervēt nevar; zem datuma lauka rāda, kuri tie ir
  const dateBooked = isFullyBooked(program?.slug, form.eventDate);
  const bookedDates = fullyBookedDates(program?.slug).filter((d) => d >= today);
  // Konkrēti pieejamie laiki (sk. PROGRAM_SLOTS): datumu un laiku izvēlas no saraksta; aizņemtie — no /api/availability
  const slots = programSlots(program?.slug);
  // Tikai noteikti datumi (sk. ALLOWED_DATES) — izvēle ar pogām; pilnībā aizņemtie un pagājušie netiek piedāvāti
  const onlyDates = allowedDates(program?.slug)?.filter((d) => d >= today && !fullyBookedDates(program?.slug).includes(d));
  // Īpaši nosacījumi izvēlētajai dienai (sk. DAY_RULES), piem. 14. decembrī — viens rīta laiks līdz 13.00, tikai viens variants
  const windows = dayWindows(program?.slug, form.eventDate);
  const atWindows = windowsAt(program?.slug, form.eventDate, form.eventTime);
  const [slotTaken, setSlotTaken] = useState<string[]>([]);
  // Rezervētie laiki ar variantiem ("2026-12-14 10:00|Divi rūķi") — dienām ar laika logiem
  const [takenVariants, setTakenVariants] = useState<string[]>([]);
  useEffect(() => {
    if ((!slots && !hasDayRules(program?.slug)) || !program) return;
    let stale = false;
    fetch(`/api/availability?program=${program.slug}`)
      .then((r) => r.json())
      .then((d) => {
        if (stale) return;
        setSlotTaken(Array.isArray(d.taken) ? d.taken : []);
        setTakenVariants(Array.isArray(d.variants) ? d.variants : []);
      })
      .catch(() => {});
    return () => {
      stale = true;
    };
  }, [slots, program]);
  const dayFull = (d: string) => isDayFull(program?.slug, d, takenVariants);
  // Brīvie logi izvēlētajā laikā un to varianti
  const freeAt = windows && form.eventTime ? freeWindows(program?.slug, form.eventDate, form.eventTime, takenVariants) : [];
  const freeVariants = windows && form.eventTime ? freeVariantsAt(program?.slug, form.eventDate, form.eventTime, takenVariants) : [];
  // Laika kļūda dienām ar laika logiem: laiks ārpus logiem vai logs jau aizņemts
  const windowError =
    windows && form.eventTime
      ? !atWindows.length
        ? t(outsideWindowsText(program?.slug, form.eventDate))
        : !freeAt.length
          ? t(WINDOW_TAKEN_TEXT)
          : undefined
      : undefined;
  // Ja šajā laikā pieejams tikai viens variants (piem. vakarā — "Divi rūķi"), tas tiek izvēlēts automātiski (sk. `variant`)
  const onlyVariant = freeVariants.length === 1 ? freeVariants[0] : undefined;
  const slotKey = `${form.eventDate} ${form.eventTime}`;
  const pickedTaken = Boolean(slots && form.eventDate && slotTaken.includes(slotKey));
  // Laika posms "09:00–10:00" (programmas ilgums — venue.hours, citādi 1 stunda)
  const slotLabel = (t: string) => `${t}–${String(Number(t.slice(0, 2)) + (venue?.hours ?? 1)).padStart(2, "0")}${t.slice(2)}`;
  // Programmai neder šī nedēļas diena (sk. ALLOWED_WEEKDAYS), piem. tikai pirmdienas–ceturtdienas
  const dayBlocked = isWeekdayBlocked(program?.slug, form.eventDate);
  const dateError = dateBooked ? t(FULLY_BOOKED_TEXT) : dayBlocked ? t(WEEKDAY_TEXT) : undefined;
  const dateHint = [
    allowedWeekdays(program?.slug) && t(WEEKDAY_HINT),
    bookedDates.length > 0 && `${t("Aizņemts:")} ${bookedDates.map((d) => dateWords(d)).join(", ")}.`,
  ]
    .filter(Boolean)
    .join(" ");
  // Izklaides programmu cenas ir bez PVN — rāda kā "150 € + PVN" (PVN netiek pieskaitīts)
  const vat = programPlusVat(form.program) ? ` + ${t("PVN")}` : "";
  // Varianti: pēc noklusējuma izvēlēts pirmais
  const variants = program ? priceVariants(program.pricing) : [];
  const variant =
    variants.find((g) => onlyVariant && sameVariant(g.title, onlyVariant))?.title ??
    variants.find((g) => g.title === variantChoice)?.title ??
    variants[0]?.title;
  // Izvēlētais variants šajā laikā nav pieejams (piem. 14. decembrī vakarā — tikai "Divi rūķi")
  const variantError = freeVariants.length && variant && !freeVariants.some((f) => sameVariant(f, variant)) ? t(variantNotFreeText(freeVariants)) : undefined;
  const programPrice = program
    ? estimateProgramPrice(program.pricing, Number(form.childrenCount), travelling, variant)
    : null;
  const roomPrice = inStudio ? venuePrice(form.eventDate, prices) : null;

  // Telpu noma: kad izvēlēts datums, noskaidro, kuri laiki tajā jau ir aizņemti
  useEffect(() => {
    if (!inStudio || !form.eventDate) return;
    const date = form.eventDate;
    let stale = false;
    fetch(`/api/availability?date=${date}`)
      .then((r) => r.json())
      .then((d) => {
        if (!stale) setBooked({ date, times: Array.isArray(d.taken) ? d.taken : [] });
      })
      .catch(() => {});
    return () => {
      stale = true;
    };
  }, [inStudio, form.eventDate]);
  const takenTimes = inStudio && booked.date === form.eventDate ? booked.times : [];
  const allTaken = VENUE_SLOTS.every((t) => takenTimes.includes(t.value));
  const timeTaken = inStudio && takenTimes.includes(form.eventTime);
  // Cenrādī rāda tikai izvēlētās norises vietas cenas: ja programmai ir atsevišķa grupa "Izbraukuma ballīte",
  // tad izbraukumam — tikai to, Smaidu Darbnīcai — tikai pārējās. Piezīmi par izbraukumu šeit nerāda:
  // izbraukuma piemaksa un ceļa izdevumi ir redzami kopsavilkumā formas apakšā.
  const isTravelGroup = (g: PriceGroup) => /izbrauk/i.test(g.title);
  const shownPricing = program?.pricing.some(isTravelGroup)
    ? program.pricing.filter((g) => isTravelGroup(g) === travelling)
    : (program?.pricing ?? []);
  const shownNote = program?.note && !/izbrauk/i.test(program.note) ? program.note : "";
  // Ceļa izdevumi skaitās tikai tad, ja aprēķins atbilst pašreizējai adresei
  const travelQuote = travelling && travel.status === "ok" && travel.address === form.address.trim() ? travel.quote : null;
  // Papildu iespējas: atzīmētās + to cena (dažām cena atkarīga no bērnu skaita)
  const chosenExtras = (program?.extras ?? [])
    .filter((x) => extras.includes(x.label))
    .map((x) => ({ label: x.label, price: extraPrice(x, Number(form.childrenCount), program?.smallMax ?? 6) }));
  const extrasTotal = chosenExtras.reduce((sum, x) => sum + (x.price ?? 0), 0);
  // Izbraukuma piemaksa — ballītēm tālāk par 10 km no Smaidu Darbnīcas (tāpat kā ceļa izdevumi).
  // Par to informējam tikai tad, kad adrese ir aprēķināta un ir tālāk (sk. ceļa izdevumu rezultātu pie adreses).
  // Ja adresi neizdevās aprēķināt — izbraukuma piemaksu skaitām vienmēr (ceļa izdevumus aprēķināsim, apstiprinot)
  const travelFailed = travelling && travel.status === "error" && travel.address === form.address.trim();
  const far = Boolean(travelQuote && travelQuote.oneWayKm > prices.freeTravelKm) || travelFailed;
  // Iestādēm izbraukuma piemaksu nepiemēro — tikai ceļa izdevumus par km
  const surcharge = far && !institution ? prices.travelSurcharge : 0;
  const total = Math.round(((programPrice ?? 0) + extrasTotal + (roomPrice ?? 0) + surcharge + (travelQuote?.cost ?? 0)) * 100) / 100;
  // Cenas paskaidrojums pie papildu iespējas
  const extraHint = (x: Extra) =>
    x.flat !== undefined
      ? eur(x.flat)
      : x.perChild !== undefined
        ? `${eur(x.perChild)} / ${t("bērnam")}`
        : `${t(x.smallLabel ?? "Mazā grupa")} — ${eur(x.small ?? 0)} · ${t(x.largeLabel ?? "Lielā grupa")} — ${eur(x.large ?? 0)}`;

  /**
   * Ceļa izdevumu aprēķins (pa ceļiem no Pasta ielas 25, Tukumā, turp un atpakaļ).
   * Tiek izsaukts, kad lietotājs pabeidz rakstīt adresi (iziet no lauka) vai nospiež pogu —
   * nevis pie katra burta, jo kartes pakalpojumi to neatļauj.
   */
  async function calculateTravel() {
    const address = form.address.trim();
    if (address.length < 4 || (travel.status !== "idle" && travel.status !== "error" && travel.address === address)) return;
    setTravel({ status: "loading", address });
    try {
      const res = await fetch(`/api/travel?${new URLSearchParams({ address })}`);
      const data = await res.json();
      setTravel(data.ok ? { status: "ok", address, quote: data } : { status: "error", address, error: t(data.error) });
    } catch {
      setTravel({ status: "error", address, error: t("Neizdevās aprēķināt. Ceļa izdevumus aprēķināsim, apstiprinot rezervāciju.") });
    }
  }

  const set = (field: keyof typeof initial) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [field]: e.target.value }));

  const fieldProps = (field: keyof typeof initial) => ({
    id: field,
    name: field,
    value: form[field] as string,
    onChange: set(field),
    "aria-invalid": errors[field] ? true : undefined,
    "aria-describedby": errors[field] ? `${field}-error` : undefined,
    className: inputClass,
  });

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    // Visi lauki ir obligāti (izņemot "Papildu informācija"); bērnu skaits un vecums — tikai programmām, kur tas ir svarīgi.
    // Programma jāizvēlas apzināti: vai nu programma, vai "Nebūs nepieciešama" (izbraukumam programma ir obligāta).
    const missing: Record<string, string> = {};
    if (!form.program || (form.program === NO_PROGRAM && !inStudio))
      missing.program = inStudio
        ? "Izvēlieties izklaides programmu vai “Nebūs nepieciešama”."
        : "Izbraukuma ballītei izvēlieties izklaides programmu.";
    if (choice && !picked) missing.choice = "Izvēlieties vienu no iespējām.";
    if (showCharacters && !character) missing.character = "Izvēlieties tēlu.";
    if (institution && !form.companyName.trim()) missing.companyName = "Norādiet nosaukumu.";
    if (travelling && !form.address.trim()) missing.address = institution ? "Norādiet adresi." : "Norādiet ballītes adresi.";
    if (slots && (!form.eventDate || !form.eventTime)) missing.eventDate = "Izvēlieties laiku.";
    else if (pickedTaken) missing.eventDate = SLOT_TAKEN_TEXT;
    else if (!form.eventDate) missing.eventDate = "Izvēlieties datumu.";
    else if (dateError) missing.eventDate = dateError;
    if (!slots && !form.eventTime) missing.eventTime = inStudio ? "Izvēlieties laiku." : institution ? "Norādiet sākuma laiku." : "Norādiet ballītes sākuma laiku.";
    else if (windowError) missing.eventTime = windowError;
    else if (variantError) missing.eventTime = variantError;
    if (form.eventDate && dayFull(form.eventDate)) missing.eventDate = DAY_FULL_TEXT;
    if ((headcount || institution) && !form.childrenCount) missing.childrenCount = "Norādiet bērnu skaitu.";
    if (headcount && !institution && !form.childAge.trim()) missing.childAge = "Norādiet gaviļnieka vecumu.";
    // Bērnu vecums ir obligāts visām izklaides programmām
    if (institution && !form.childAge.trim()) missing.childAge = "Norādiet bērnu vecumu.";
    if (program && !institution && !form.childrenAge.trim()) missing.childrenAge = "Norādiet bērnu vecumu.";
    // Cenai jābūt zināmai — rezervāciju ar cenu "pēc vienošanās" nepieņem
    if (program && program.pricing.length > 0 && programPrice === null && !missing.childrenCount && form.childrenCount) {
      missing[headcount || institution ? "childrenCount" : "program"] = PRICE_UNKNOWN_TEXT;
    }
    // Ceļa izdevumi: ja tos neizdodas aprēķināt, rezervāciju tāpat pieņem (aprēķināsim, apstiprinot); tikai jāuzgaida aprēķins
    if (travelling && form.address.trim() && travel.status === "loading" && !missing.address) {
      missing.address = "Uzgaidiet — tiek aprēķināti ceļa izdevumi.";
    }
    if (!form.parentName.trim()) missing.parentName = "Norādiet vārdu.";
    if (!form.phone.trim()) missing.phone = "Norādiet telefonu.";
    if (!form.email.trim()) missing.email = "Norādiet e-pastu.";
    if (!form.consent) missing.consent = "Nepieciešama piekrišana datu apstrādei.";
    const first = Object.keys(missing)[0];
    if (first) {
      setErrors(tErrors(missing));
      setMessage(t("Lūdzu, aizpildiet iezīmētos laukus."));
      setState("error");
      // Aizritina līdz pirmajam neaizpildītajam laukam
      const el = document.getElementById(first === "eventTime" && inStudio ? "time-label" : first);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement) el.focus({ preventScroll: true });
      return;
    }
    setState("sending");
    setErrors({});
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          program: form.program === NO_PROGRAM ? "" : form.program,
          // Papildu iespējas pievieno ziņojumam — tā tās redzamas panelī un e-pasta paziņojumā
          message: [
            form.message.trim(),
            // Programmas variants — pēc tā serveris rēķina izmaksas e-pastam un panelim (sk. bookingCosts)
            variant && `Izvēle: ${variant}`,
            choice && picked && `${choice.label}: ${picked}`,
            showCharacters && character && `Tēls: ${character}`,
            chosenExtras.length > 0 &&
              `Papildu iespējas: ${chosenExtras.map((x) => `${x.label}${x.price !== null ? ` (${eur(x.price)})` : ""}`).join(", ")}`,
          ]
            .filter(Boolean)
            .join("\n\n"),
          eventTime: form.eventTime,
          inquiryType: "private",
          website,
          startedAt,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setState("sent");
        setForm(start);
        setTravel({ status: "idle" });
        setExtras([]);
        setVariantChoice("");
        setPicked("");
        setCharacter("");
        return;
      }
      setErrors(tErrors(data.errors ?? {}));
      setMessage(t(data.error ?? "Lūdzu, pārbaudiet iezīmētos laukus."));
      setState("error");
    } catch {
      setMessage(t("Neizdevās nosūtīt. Pārbaudiet interneta savienojumu vai zvaniet mums."));
      setState("error");
    }
  }

  // Kopsavilkuma rindas biļetē: datums, laiks, vieta (rādām tikai to, kas jau izvēlēts)
  const dateLabel = form.eventDate
    ? new Date(`${form.eventDate}T12:00:00`).toLocaleDateString(tag, { weekday: "long", day: "numeric", month: "long" })
    : "";
  const timeLabel = inStudio
    ? (VENUE_SLOTS.find((t) => t.value === form.eventTime)?.label ?? "")
    : slots && form.eventTime
      ? slotLabel(form.eventTime)
      : form.eventTime;
  const placeLabel = venue ? venue.name : inStudio ? "Smaidu Darbnīca, Pasta iela 25, Tukums" : form.address.trim();
  const hasCosts = programPrice !== null || roomPrice !== null || chosenExtras.length > 0;

  if (state === "sent") {
    return (
      // Pēc nosūtīšanas lapa ir aizritināta līdz formas apakšai — pārceļ skatu uz paziņojumu, lai tas ir redzams ekrāna vidū
      <div
        role="status"
        ref={(el) => el?.scrollIntoView({ behavior: "smooth", block: "center" })}
        className="relative z-10 mx-auto flex max-w-2xl flex-col items-center rounded-3xl bg-white p-10 text-center shadow-xl ring-1 ring-line md:p-14"
      >
        <span className="grid size-16 place-items-center rounded-full bg-brand text-ink">
          <CircleCheck className="size-8" aria-hidden />
        </span>
        <h2 className="display mt-7 text-3xl md:text-4xl">
          {t("Pieteikums")} <span className="sticker">{t("saņemts")}</span>
        </h2>
        <p className="mt-5 max-w-md leading-7 text-ink-soft">{t("Paldies! Sazināsimies ar jums, lai apstiprinātu rezervāciju.")}</p>
        <button type="button" className={cn(buttonClass("outline"), "mt-8")} onClick={() => setState("idle")}>
          {t("Jauns pieteikums")}
        </button>
      </div>
    );
  }

  // Soļa kartīte: liels numurs + virsraksts (kā "Ballītes gaita" programmu lapās)
  const step = "relative rounded-3xl bg-white p-6 ring-1 ring-line sm:p-8";
  const stepHead = (n: string, title: string) => (
    <legend className="float-left mb-6 flex w-full items-center gap-4">
      <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand font-display text-lg font-extrabold">
        {n}
      </span>
      <span className="font-display text-xl font-extrabold tracking-tight uppercase sm:text-2xl">{t(title)}</span>
    </legend>
  );
  // Biļetes rinda: etiķete + vērtība
  const ticketRow = (label: string, value: React.ReactNode) => (
    <div className="flex justify-between gap-4">
      <dt className="text-white/60">{t(label)}</dt>
      <dd className="text-right font-semibold">{typeof value === "string" ? t(value) : value}</dd>
    </div>
  );

  return (
    <form onSubmit={onSubmit} noValidate className="relative grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-8">
      <Honeypot value={website} onChange={setWebsite} />

      <div className="space-y-6">
        {/* 1. solis — izklaides programma (vai "Nebūs nepieciešama", ja vajag tikai telpas); iestādes formā — tikai varianta izvēle */}
        <fieldset className={step}>
          {stepHead("01", institution ? "Programma" : t("Izklaides programma"))}
          <div className="clear-both grid gap-5">
            {!institution && (
            <Field id="program" label={t("Izklaides programma")} required error={errors.program}>
              <select
                {...fieldProps("program")}
                onChange={(e) => {
                  setForm((f) => ({ ...f, program: e.target.value }));
                  setExtras([]);
                  setVariantChoice("");
                  setErrors((er) => ({ ...er, program: "" }));
                }}
              >
                <option value="">{t("Izvēlieties izklaides programmu")}</option>
                <option value={NO_PROGRAM}>{t("Nebūs nepieciešama")}</option>
                {programs.map((p) => (
                  <option key={p.slug} value={p.slug}>
                    {t(p.title)}
                    {fromPrice(p.pricing) !== null ? ` — ${t("no {price} €", { price: fromPrice(p.pricing) ?? 0 })}${programPlusVat(p.slug) ? ` + ${t("PVN")}` : ""}` : ""}
                  </option>
                ))}
              </select>
            </Field>
            )}

            {/* Telpu noma bez programmas — citu animatoru programmas mūsu telpās nav paredzētas */}
            {!institution && inStudio && form.program === NO_PROGRAM && (
              <p className="rounded-2xl bg-brand/25 p-4 text-sm leading-6">
                <strong>{t("Lūdzu, ņemiet vērā:")}</strong> {t("mūsu telpās nav paredzēts vadīt izklaides programmas citiem animatoriem. Izklaides programmas piedāvājam mēs paši — tās varat izvēlēties šeit augstāk. Par šī noteikuma neievērošanu — sods 50 €.")}
              </p>
            )}

            {/* Izvēlētās programmas cenrādis (ja ir atsevišķas izbraukuma cenas — tikai izvēlētajai norises vietai) */}
            {/* Programmai ar variantiem (piem. sejas apgleznošana ar vai bez tetovējumiem) cenrādis ir izvēle: */}
            {/* katrs variants ir kartīte ar savām cenām, un izmaksas rēķina pēc izvēlētā */}
            {program && variants.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-bold" id="variant-label">
                  {t("Izvēlieties")}<span className="ml-0.5 text-destructive" aria-hidden> *</span>
                </p>
                <div role="radiogroup" aria-labelledby="variant-label" className="grid gap-3 sm:grid-cols-2">
                  {variants.map((g) => {
                    const active = g.title === variant;
                    return (
                      <label
                        key={g.title}
                        className={cn(
                          "block cursor-pointer rounded-2xl border-2 p-4 text-sm transition-colors",
                          active ? "border-ink bg-brand" : "border-line hover:border-ink",
                        )}
                      >
                        <input
                          type="radio"
                          name="variant"
                          value={g.title}
                          checked={active}
                          onChange={() => setVariantChoice(g.title)}
                          className="sr-only"
                        />
                        <span className="block leading-snug font-extrabold">{t(g.title)}</span>
                        <span className="mt-2 block space-y-1">
                          {g.options.map((o) => (
                            <span key={o.label} className="flex justify-between gap-3">
                              <span className={active ? "text-ink/75" : "text-ink-soft"}>{t(o.label)}</span>
                              <span className="font-bold whitespace-nowrap">{o.price === null ? t("pēc vienošanās") : `${eur(o.price)}${vat}`}</span>
                            </span>
                          ))}
                        </span>
                      </label>
                    );
                  })}
                </div>
                {shownNote && <p className="text-sm text-ink-soft">{t(shownNote)}</p>}
              </div>
            )}
            {program && variants.length === 0 && program.pricing.length > 0 && (
              <div className={cn("grid gap-4 rounded-2xl bg-surface p-5 text-sm", shownPricing.length > 1 && "sm:grid-cols-2")}>
                {shownPricing.map((g) => (
                  <div key={g.title}>
                    <p className="font-extrabold">{t(g.title)}</p>
                    <dl className="mt-2 space-y-1">
                      {g.options.map((o) => (
                        <div key={o.label} className="flex justify-between gap-3">
                          <dt className="text-ink-soft">{t(o.label)}</dt>
                          <dd className="font-bold whitespace-nowrap">{o.price === null ? t("pēc vienošanās") : `${eur(o.price)}${vat}`}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                ))}
                {shownNote && <p className={cn("text-ink-soft", shownPricing.length > 1 && "sm:col-span-2")}>{t(shownNote)}</p>}
              </div>
            )}

            {/* Obligātā izvēle (piem. virtuļi vai vafeles) */}
            {choice && (
              <div className="space-y-2">
                <p className="text-sm font-bold" id="choice">
                  {t(choice.title ?? choice.label)}<span className="ml-0.5 text-destructive" aria-hidden> *</span>
                </p>
                <div role="radiogroup" aria-labelledby="choice" className="grid gap-3 sm:grid-cols-2">
                  {choice.options.map((o) => {
                    const active = picked === o;
                    return (
                      <label
                        key={o}
                        className={cn(
                          "flex cursor-pointer items-center gap-3 rounded-2xl border-2 p-4 text-sm font-extrabold transition-colors",
                          active ? "border-ink bg-brand" : "border-line hover:border-ink",
                        )}
                      >
                        <input
                          type="radio"
                          name="choice"
                          value={o}
                          checked={active}
                          onChange={() => {
                            setPicked(o);
                            setErrors((er) => ({ ...er, choice: "" }));
                          }}
                          className="size-5 shrink-0 accent-ink"
                        />
                        {o}
                      </label>
                    );
                  })}
                </div>
                {errors.choice && (
                  <p role="alert" className="text-sm font-semibold text-destructive">
                    {errors.choice}
                  </p>
                )}
              </div>
            )}

            {/* Pārsteiguma tēls — pieejamie tēli ar bildēm, jāizvēlas viens */}
            {showCharacters && (
              <div className="space-y-2">
                <p className="text-sm font-bold" id="character">
                  {t("Izvēlieties tēlu")}<span className="ml-0.5 text-destructive" aria-hidden> *</span>
                </p>
                <div role="radiogroup" aria-labelledby="character" className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5">
                  {characters.map((c) => {
                    const active = character === c.name;
                    return (
                      <label
                        key={c.name}
                        className={cn(
                          "flex cursor-pointer flex-col overflow-hidden rounded-2xl border-2 bg-white transition-colors",
                          active ? "border-ink ring-3 ring-brand" : "border-line hover:border-ink",
                        )}
                      >
                        <input
                          type="radio"
                          name="character"
                          value={c.name}
                          checked={active}
                          onChange={() => {
                            setCharacter(c.name);
                            setErrors((er) => ({ ...er, character: "" }));
                          }}
                          className="sr-only"
                        />
                        <span className="relative aspect-[4/5]">
                          {c.image && (
                            <Image
                              src={c.image}
                              alt={c.name}
                              fill
                              sizes="(min-width: 1024px) 15vw, (min-width: 640px) 22vw, 30vw"
                              className="object-contain p-2"
                              unoptimized={!isOptimizable(c.image)}
                            />
                          )}
                        </span>
                        <span className={cn("px-2 py-2 text-center text-xs font-extrabold uppercase", active && "bg-brand")}>{t(c.name)}</span>
                      </label>
                    );
                  })}
                </div>
                {errors.character && (
                  <p role="alert" className="text-sm font-semibold text-destructive">
                    {errors.character}
                  </p>
                )}
              </div>
            )}

            {/* Papildu iespējas (ja programmai tādas ir) */}
            {program?.extras && program.extras.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-bold" id="extras-label">{t("Papildu iespējas")}</p>
                <div role="group" aria-labelledby="extras-label" className="grid gap-2 sm:grid-cols-2">
                  {program.extras.map((x) => {
                    const checked = extras.includes(x.label);
                    return (
                      <label
                        key={x.label}
                        className={cn(
                          "flex cursor-pointer items-start gap-3 rounded-2xl border-2 px-4 py-3 text-sm leading-6 transition-colors",
                          checked ? "border-ink bg-brand" : "border-line hover:border-ink",
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => setExtras((list) => (e.target.checked ? [...list, x.label] : list.filter((l) => l !== x.label)))}
                          className="mt-0.5 size-5 shrink-0 accent-ink"
                        />
                        <span>
                          <span className="block font-bold">{t(x.label)}</span>
                          {/* Cenas pēc grupas lieluma — katra savā rindā */}
                          {extraHint(x).split(" · ").map((line) => (
                            <span key={line} className={cn("block", checked ? "text-ink/75" : "text-ink-soft")}>{line}</span>
                          ))}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </fieldset>

        {/* 2. solis — vieta un laiks */}
        <fieldset className={step}>
          {stepHead("02", "Vieta un laiks")}
          <div className="clear-both grid gap-5 sm:grid-cols-2">
            {institution && (
              <Field id="companyName" label={t(institution.nameLabel)} required error={errors.companyName} className="sm:col-span-2">
                <input {...fieldProps("companyName")} autoComplete="organization" />
              </Field>
            )}
            {venue && (
              <p className="flex items-start gap-3 rounded-2xl bg-surface p-4 text-sm leading-6 sm:col-span-2">
                <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>
                  <strong>{t("Norises vieta:")}</strong> {venue.name}
                </span>
              </p>
            )}
            {!institution && !venue && (
            <div className="space-y-2 sm:col-span-2">
              <p className="text-sm font-bold" id="location-label">
                {t("Norises vieta")}<span className="ml-0.5 text-destructive" aria-hidden> *</span>
              </p>
              <div role="radiogroup" aria-labelledby="location-label" className="grid grid-cols-2 gap-3">
                {(
                  [
                    [LOCATIONS.studio, DoorOpen, "Pasta iela 25, Tukums"],
                    [LOCATIONS.travel, Car, t("Pie jums")],
                  ] as const
                ).map(([loc, Icon, sub]) => {
                  const active = form.location === loc;
                  return (
                    <label
                      key={loc}
                      className={cn(
                        "flex cursor-pointer flex-col gap-3 rounded-2xl border-2 p-4 transition-colors sm:flex-row sm:items-center",
                        active ? "border-ink bg-ink text-white" : "border-line hover:border-ink",
                      )}
                    >
                      <input
                        type="radio"
                        name="location"
                        value={loc}
                        checked={active}
                        onChange={() => setForm((f) => ({ ...f, location: loc, eventTime: "" }))}
                        className="sr-only"
                      />
                      <span className={cn("grid size-11 shrink-0 place-items-center rounded-xl", active ? "bg-brand text-ink" : "bg-surface")}>
                        <Icon className="size-5" aria-hidden />
                      </span>
                      <span>
                        <span className="block leading-tight font-extrabold">{t(loc)}</span>
                        <span className={cn("mt-0.5 block text-sm", active ? "text-white/70" : "text-ink-soft")}>{t(sub)}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
            )}

            {inStudio ? (
              <p className="rounded-2xl bg-surface p-4 text-sm leading-6 sm:col-span-2">
                <strong>{t("Telpu noma (3 h):")}</strong> {t("pirmdiena–ceturtdiena")} {prices.venueWeekday} €, {t("piektdiena–svētdiena")} {prices.venueWeekend} €.
              </p>
            ) : travelling ? (
              <>
                {/* Izbraukumā — programmas citās ballīšu telpās Tukumā nevadām (izņemot sejas apgleznošanu) */}
                {!institution && form.program !== "sejas-apgleznosana" && (
                  <p className="rounded-2xl bg-brand/25 p-4 text-sm leading-6 sm:col-span-2">
                    <strong>{t("Lūdzu, ņemiet vērā:")}</strong> {t("izklaides programmas nevadām citās ballīšu telpās, kas atrodas Tukumā. Izņēmums — sejas apgleznošana.")}
                  </p>
                )}
                <Field
                  id="address"
                  label={t(institution?.addressLabel ?? "Ballītes adrese")}
                  required
                  error={errors.address}
                  hint={t("Ar pasta indeksu, piem.: Rīgas iela 5, Tukums, LV-3101 vai “Dreijeri”, Krimuldas pag., LV-2145")}
                  className="sm:col-span-2"
                >
                  <div className="flex gap-2">
                    <input
                      {...fieldProps("address")}
                      onBlur={calculateTravel}
                      autoComplete="street-address"
                      placeholder={t("Iela, mājas nr., pilsēta")}
                    />
                    <button
                      type="button"
                      onClick={calculateTravel}
                      className="shrink-0 rounded-2xl border-2 border-ink px-4 text-sm font-bold transition-colors hover:bg-ink hover:text-white"
                    >
                      {t("Aprēķināt")}
                    </button>
                  </div>
                </Field>

                {/* Ceļa izdevumu rezultāts */}
                {travel.status !== "idle" && travel.address === form.address.trim() && (
                  <div aria-live="polite" className="flex items-start gap-3 rounded-2xl bg-surface p-4 text-sm leading-6 sm:col-span-2">
                    {travel.status === "loading" ? (
                      <>
                        <LoaderCircle className="mt-0.5 size-4 shrink-0 animate-spin" aria-hidden /> {t("Aprēķina attālumu…")}
                      </>
                    ) : travel.status === "error" ? (
                      <p>{travel.error}</p>
                    ) : (
                      <>
                        <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
                        <div>
                          {travel.quote.oneWayKm <= prices.freeTravelKm ? (
                            <p>
                              <strong>{t("Ceļa izdevumi: 0 €")}</strong> — {travel.quote.oneWayKm.toLocaleString(tag)} {t("km vienā virzienā.")}{" "}
                              {institution
                                ? t("Adresēm līdz {km} km ceļa izdevumus nerēķinām.", { km: prices.freeTravelKm })
                                : t("Adresēm līdz {km} km izbraukuma piemaksu un ceļa izdevumus nerēķinām.", { km: prices.freeTravelKm })}
                            </p>
                          ) : (
                            <>
                              <p>
                                <strong>{t("Ceļa izdevumi:")} {eur(travel.quote.cost)}</strong> —{" "}
                                {t("{one} km vienā virzienā, {round} km turp un atpakaļ.", { one: travel.quote.oneWayKm.toLocaleString(tag), round: travel.quote.roundTripKm.toLocaleString(tag) })}
                              </p>
                              <p className="mt-1">
                                {institution
                                  ? t("Adresēm tālāk par {km} km no Smaidu Darbnīcas (Pasta iela 25, Tukums) tiek pieskaitīti ceļa izdevumi — {rate} par km turp un atpakaļ.", { km: prices.freeTravelKm, rate: eur(prices.travelRate) })
                                  : t("Izbraukuma ballītēm tālāk par {km} km no Smaidu Darbnīcas (Pasta iela 25, Tukums) tiek pieskaitīta izbraukuma piemaksa {surcharge} un ceļa izdevumi — {rate} par km turp un atpakaļ.", { km: prices.freeTravelKm, surcharge: eur(prices.travelSurcharge), rate: eur(prices.travelRate) })}
                              </p>
                            </>
                          )}
                          <p className="mt-1 text-ink-soft">{t("Atrastā adrese:")} {travel.quote.address}</p>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </>
            ) : null}

            {/* Programmai ar konkrētiem laikiem — izvēle no pieejamajiem laikiem (aizņemtie nav izvēlami) */}
            {slots ? (
              <div className="space-y-3 sm:col-span-2" id="eventDate">
                <p className="text-sm font-bold">
                  {t("Pieejamie laiki")}<span className="ml-0.5 text-destructive" aria-hidden> *</span>
                </p>
                {slots.map((d) => (
                  <div key={d.date}>
                    <p className="mb-2 text-sm font-extrabold first-letter:uppercase">
                      {new Date(`${d.date}T12:00:00`).toLocaleDateString(tag, { weekday: "long", day: "numeric", month: "long" })}
                    </p>
                    <div role="radiogroup" aria-label={d.date} className="grid gap-2 sm:gap-3" style={{ gridTemplateColumns: `repeat(${Math.min(d.times.length, 3)}, minmax(0, 1fr))` }}>
                      {d.times.map((tm) => {
                        const taken = slotTaken.includes(`${d.date} ${tm}`);
                        const active = form.eventDate === d.date && form.eventTime === tm && !taken;
                        return (
                          <label
                            key={tm}
                            className={cn(
                              "flex flex-col items-center rounded-2xl border-2 px-2 py-3 text-center transition-colors",
                              taken
                                ? "cursor-not-allowed border-line bg-surface text-ink/35"
                                : active
                                  ? "cursor-pointer border-ink bg-brand"
                                  : "cursor-pointer border-line hover:border-ink",
                            )}
                          >
                            <input
                              type="radio"
                              name="slot"
                              value={`${d.date} ${tm}`}
                              checked={active}
                              disabled={taken}
                              onChange={() => {
                                setForm((f) => ({ ...f, eventDate: d.date, eventTime: tm }));
                                setErrors((er) => ({ ...er, eventDate: "" }));
                              }}
                              className="sr-only"
                            />
                            <span className={cn("text-sm font-extrabold whitespace-nowrap sm:text-base", taken && "line-through")}>{slotLabel(tm)}</span>
                            {taken && <span className="mt-0.5 text-xs font-semibold">{t("aizņemts")}</span>}
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ))}
                {(errors.eventDate || pickedTaken) && (
                  <p role="alert" className="text-sm font-semibold text-destructive">
                    {pickedTaken ? SLOT_TAKEN_TEXT : errors.eventDate}
                  </p>
                )}
              </div>
            ) : onlyDates ? (
              <div className="space-y-2 sm:col-span-2" id="eventDate">
                <p className="text-sm font-bold" id="date-label">
                  {t("Pieejamie datumi")}<span className="ml-0.5 text-destructive" aria-hidden> *</span>
                </p>
                <div role="radiogroup" aria-labelledby="date-label" className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
                  {onlyDates.map((d) => {
                    const full = dayFull(d);
                    const active = form.eventDate === d && !full;
                    return (
                      <label
                        key={d}
                        className={cn(
                          "flex flex-col items-center rounded-2xl border-2 px-2 py-3 text-center transition-colors",
                          full
                            ? "cursor-not-allowed border-line bg-surface text-ink/35"
                            : active
                              ? "cursor-pointer border-ink bg-brand"
                              : "cursor-pointer border-line hover:border-ink",
                        )}
                      >
                        <input
                          type="radio"
                          name="eventDate"
                          value={d}
                          checked={active}
                          disabled={full}
                          onChange={() => {
                            setForm((f) => ({ ...f, eventDate: d }));
                            // Dienai ar vienu pieejamo variantu — izvēlas to uzreiz
                            const ws = dayWindows(program?.slug, d);
                            if (ws?.length === 1 && ws[0].variants?.length === 1) setVariantChoice(ws[0].variants[0]);
                            setErrors((er) => ({ ...er, eventDate: "", eventTime: "" }));
                          }}
                          className="sr-only"
                        />
                        <span className="text-sm font-extrabold first-letter:uppercase">
                          {new Date(`${d}T12:00:00`).toLocaleDateString(tag, { weekday: "long" })}
                        </span>
                        <span className="text-sm">{new Date(`${d}T12:00:00`).toLocaleDateString(tag, { day: "numeric", month: "long" })}</span>
                        {full ? (
                          <span className="text-xs font-semibold">{t("Aizņemts")}</span>
                        ) : (
                          dayWindows(program?.slug, d) && <span className="text-xs font-semibold">{t("noteikti laiki")}</span>
                        )}
                      </label>
                    );
                  })}
                </div>
                {onlyDates.length === 0 && <p className="text-sm font-semibold">{t("Brīvu datumu vairs nav.")}</p>}
                {windows && !dayFull(form.eventDate) && (
                  <div className="rounded-2xl bg-surface p-4 text-sm leading-6">
                    <p className="font-extrabold">{t("Pieejamie laiki šajā datumā:")}</p>
                    <ul className="mt-1 space-y-1">
                      {dayRuleLines(program?.slug, form.eventDate, takenVariants).map((line) => (
                        <li key={line} className="flex gap-2">
                          <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-ink" />
                          {t(line)}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {errors.eventDate && (
                  <p role="alert" className="text-sm font-semibold text-destructive">
                    {errors.eventDate}
                  </p>
                )}
              </div>
            ) : (
            <Field
              id="eventDate"
              label={t("Vēlamais datums")}
              required
              error={dateError ?? errors.eventDate}
              hint={dateHint || undefined}
              className={inStudio ? "sm:col-span-2" : undefined}
            >
              <input {...fieldProps("eventDate")} type="date" min={today} aria-invalid={dateError || errors.eventDate ? true : undefined} />
            </Field>
            )}
            {/* Izbraukuma ballītei — brīvi izvēlams sākuma laiks (telpām zemāk ir trīs laika posmi) */}
            {!inStudio && !slots && (
              <Field
                id="eventTime"
                label={t("Vēlamais laiks")}
                required
                error={windowError ?? variantError ?? errors.eventTime}
                hint={freeVariants.length ? `${t("Šajā laikā:")} ${freeVariants.map((v) => `“${t(v)}”`).join(` ${t("vai")} `)}.` : undefined}
              >
                <TimeSelect
                  id="eventTime"
                  value={form.eventTime}
                  onChange={(v) => {
                    setForm((f) => ({ ...f, eventTime: v }));
                    setErrors((er) => ({ ...er, eventTime: "" }));
                  }}
                  className={inputClass}
                  invalid={Boolean(errors.eventTime)}
                />
              </Field>
            )}

            {/* Brīdinājums par sākuma laiku — uzreiz zem datuma un laika */}
            {notice && (
              <div className="flex items-start gap-3.5 rounded-2xl bg-brand p-4 text-sm leading-6 font-semibold sm:col-span-2 sm:p-5">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-ink text-brand">
                  <Clock className="size-4" aria-hidden />
                </span>
                <div className="space-y-2">
                  <p className="font-display font-extrabold uppercase">{t("Svarīgi!")}</p>
                  {notice.split(/\n{2,}/).map((para) => (
                    <p key={para}>{t(para)}</p>
                  ))}
                </div>
              </div>
            )}

            {/* Telpu nomas laiki — trīs pogas; aizņemtos laikus izvēlēties nevar */}
            {inStudio && (
              <div className="space-y-2 sm:col-span-2">
                <p className="text-sm font-bold" id="time-label">
                  {t("Vēlamais laiks")}<span className="ml-0.5 text-destructive" aria-hidden> *</span>
                </p>
                <div role="radiogroup" aria-labelledby="time-label" className="grid grid-cols-3 gap-2 sm:gap-3">
                  {VENUE_SLOTS.map((slot) => {
                    const taken = takenTimes.includes(slot.value);
                    const active = form.eventTime === slot.value && !taken;
                    return (
                      <label
                        key={slot.value}
                        className={cn(
                          "flex flex-col items-center rounded-2xl border-2 px-2 py-3 text-center transition-colors",
                          taken
                            ? "cursor-not-allowed border-line bg-surface text-ink/35"
                            : active
                              ? "cursor-pointer border-ink bg-brand"
                              : "cursor-pointer border-line hover:border-ink",
                        )}
                      >
                        <input
                          type="radio"
                          name="eventTime"
                          value={slot.value}
                          checked={active}
                          disabled={taken}
                          onChange={() => setForm((f) => ({ ...f, eventTime: slot.value }))}
                          className="sr-only"
                        />
                        <span className={cn("text-sm font-extrabold whitespace-nowrap sm:text-base", taken && "line-through")}>{slot.label}</span>
                        {taken && <span className="mt-0.5 text-xs font-semibold">{t("aizņemts")}</span>}
                      </label>
                    );
                  })}
                </div>
                {(allTaken || timeTaken) && (
                  <p role="alert" className="text-sm font-semibold text-destructive">
                    {allTaken ? t("Šajā datumā visi laiki ir aizņemti — lūdzu, izvēlieties citu datumu.") : t("Šis laiks šajā datumā jau ir aizņemts — izvēlieties citu.")}
                  </p>
                )}
                {errors.eventTime && (
                  <p id="eventTime-error" role="alert" className="text-sm font-semibold text-destructive">
                    {errors.eventTime}
                  </p>
                )}
              </div>
            )}

            <Field
              id="childrenCount"
              label={t("Bērnu skaits")}
              required={headcount || Boolean(institution)}
              error={errors.childrenCount}
            >
              <input {...fieldProps("childrenCount")} type="number" inputMode="numeric" min={1} />
            </Field>
            {institution && (
              <Field id="childAge" label={t("Bērnu vecums")} required error={errors.childAge}>
                <input {...fieldProps("childAge")} placeholder={t("Piem. 7 gadi / 1. klase")} />
              </Field>
            )}
            {!institution && program && (
              <Field id="childrenAge" label={t("Bērnu vecums")} required error={errors.childrenAge}>
                <input {...fieldProps("childrenAge")} maxLength={40} placeholder={t("Piem. 5–8 gadi")} />
              </Field>
            )}
            {!institution && (
              <Field id="childAge" label={t("Gaviļnieka vecums")} required={headcount} error={errors.childAge} className={program ? "sm:col-span-2" : undefined}>
                <input {...fieldProps("childAge")} />
              </Field>
            )}
          </div>
        </fieldset>

        {/* 3. solis — kontakti */}
        <fieldset className={step}>
          {stepHead("03", "Kontakti")}
          <div className="clear-both grid gap-5 sm:grid-cols-2">
            <Field id="parentName" label={institution ? t("Kontaktpersona") : t("Vārds")} required error={errors.parentName}>
              <input {...fieldProps("parentName")} autoComplete="name" required />
            </Field>
            <Field id="phone" label={t("Telefons")} required error={errors.phone}>
              <input {...fieldProps("phone")} type="tel" autoComplete="tel" placeholder="+371" required />
            </Field>
            {/* Apstiprinājums un visa turpmākā saziņa notiek pa e-pastu — tāpēc tas ir obligāts */}
            <Field
              id="email"
              label={t("E-pasts")}
              required
              error={errors.email}
              hint={t("Uz šo e-pastu nosūtīsim rezervācijas apstiprinājumu.")}
              className="sm:col-span-2"
            >
              <input {...fieldProps("email")} type="email" autoComplete="email" required />
            </Field>
            <Field id="message" label={t("Papildu informācija")} error={errors.message} className="sm:col-span-2">
              <textarea {...fieldProps("message")} rows={4} placeholder={institution ? undefined : t("Pastāstiet par ballīti…")} />
            </Field>
          </div>
        </fieldset>
      </div>

      {/* Biļete: izvēlētā programma, datums, izmaksas un pieteikšanas poga (lielā ekrānā paliek redzama ritinot) */}
      <aside className="overflow-hidden rounded-3xl bg-ink text-white ring-1 ring-white/15 lg:sticky lg:top-28" aria-label={t("Rezervācijas kopsavilkums")}>
        {program?.image && (
          <div className="relative aspect-[16/10]">
            <Image
              src={program.image}
              alt=""
              fill
              sizes="(min-width: 1024px) 380px, 100vw"
              unoptimized={!isOptimizable(program.image)}
              className="object-cover"
            />
            <span aria-hidden className="absolute inset-0 bg-linear-to-t from-ink via-ink/20 to-transparent" />
          </div>
        )}
        <div className={cn("p-6 sm:p-7", program?.image && "relative -mt-10")}>
          <p className="text-xs font-extrabold tracking-[0.14em] text-brand uppercase">{t("Jūsu rezervācija")}</p>
          {(program || form.program === NO_PROGRAM) && (
            <p className="mt-2 font-display text-2xl leading-tight font-extrabold uppercase">{t(program?.title ?? "Telpu noma")}</p>
          )}

          <dl className="mt-5 space-y-2 text-sm">
            {dateLabel && ticketRow("Datums", dateLabel)}
            {timeLabel && ticketRow("Laiks", timeLabel)}
            {institution && form.companyName.trim() && ticketRow(institution.ticketLabel ?? institution.nameLabel.split(" ")[0], form.companyName.trim())}
            {placeLabel && ticketRow("Vieta", placeLabel)}
            {choice && picked && ticketRow(choice.label, picked)}
            {showCharacters && character && ticketRow("Tēls", character)}
            {form.childrenCount && ticketRow(t("Bērnu skaits"), form.childrenCount)}
          </dl>

          {/* Biļetes "perforācija" */}
          <div aria-hidden className="relative my-6 border-t-2 border-dashed border-white/20">
            <span className="absolute top-1/2 -left-10 size-6 -translate-y-1/2 rounded-full bg-paper sm:-left-11" />
            <span className="absolute top-1/2 -right-10 size-6 -translate-y-1/2 rounded-full bg-paper sm:-right-11" />
          </div>

          <div aria-live="polite">
            <p className="text-xs font-extrabold tracking-[0.14em] text-white/60 uppercase">Izmaksas</p>
            {hasCosts ? (
              <dl className="mt-3 space-y-2 text-sm">
                {program && ticketRow(variant ?? program.title, programPrice === null ? (form.childrenCount ? t("pēc vienošanās") : t("norādiet bērnu skaitu")) : `${eur(programPrice)}${vat}`)}
                {chosenExtras.map((x) => (
                  <div key={x.label} className="flex justify-between gap-4">
                    <dt className="text-white/60">{t(x.label)}</dt>
                    <dd className="text-right font-semibold whitespace-nowrap">{x.price === null ? t("norādiet bērnu skaitu") : eur(x.price)}</dd>
                  </div>
                ))}
                {roomPrice !== null && ticketRow("Telpu noma", eur(roomPrice))}
                {surcharge > 0 && ticketRow("Izbraukuma piemaksa", eur(surcharge))}
                {travelQuote && ticketRow(`${t("Ceļa izdevumi")} (${travelQuote.roundTripKm.toLocaleString(tag)} km)`, eur(travelQuote.cost))}
                {travelFailed && ticketRow("Ceļa izdevumi", "aprēķināsim, apstiprinot")}
                <div className="flex items-end justify-between gap-4 border-t border-white/15 pt-4">
                  <dt className="font-extrabold">Kopā</dt>
                  <dd className="font-display text-3xl leading-none font-extrabold text-brand">{eur(total)}</dd>
                </div>
              </dl>
            ) : (
              <p className="mt-3 text-sm leading-6 text-white/60">{t("Izvēlieties programmu un datumu — šeit parādīsies izmaksas.")}</p>
            )}
            {program && vat && hasCosts && <p className="mt-3 text-sm text-white/60">{t(VAT_NOTE)}</p>}
            {travelling && !travelQuote && hasCosts && (
              <p className="mt-3 text-sm text-white/60">{t(institution ? "Ievadiet adresi, lai aprēķinātu ceļa izdevumus." : "Ievadiet ballītes adresi, lai aprēķinātu ceļa izdevumus.")}</p>
            )}
          </div>

          <div className="mt-6 space-y-2">
            <label className="flex items-start gap-3 text-sm leading-6 text-white/85">
              <input
                type="checkbox"
                checked={form.consent}
                onChange={(e) => setForm((f) => ({ ...f, consent: e.target.checked }))}
                id="consent"
                className="mt-1 size-5 shrink-0 accent-brand"
                aria-invalid={errors.consent ? true : undefined}
                aria-describedby={errors.consent ? "consent-error" : undefined}
              />
              <span>
                {t("Piekrītu datu apstrādei rezervācijas veikšanai.")}{" "}
                <Link href="/privatuma-politika" className="font-semibold text-white underline decoration-brand decoration-2 underline-offset-4">
                  {t("Privātuma politika")}
                </Link>
                {inStudio && (
                  <>
                    {" · "}
                    <Link
                      href="/telpu-noma#noteikumi"
                      target="_blank"
                      className="font-semibold text-white underline decoration-brand decoration-2 underline-offset-4"
                    >
                      {t("Telpu lietošanas noteikumi")}
                    </Link>
                  </>
                )}
              </span>
            </label>
            {errors.consent && (
              <p id="consent-error" role="alert" className="text-sm font-semibold text-red-300">
                {errors.consent}
              </p>
            )}
          </div>

          {state === "error" && (
            <p role="alert" className="mt-4 rounded-2xl bg-red-500/15 px-4 py-3 text-sm font-semibold text-red-200">
              {message}
            </p>
          )}

          <button
            type="submit"
            disabled={state === "sending" || timeTaken || Boolean(dateError) || pickedTaken}
            className={cn(buttonClass("primary", "lg"), "mt-6 w-full disabled:opacity-60")}
          >
            {state === "sending" ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <Send className="size-4" aria-hidden />}
            {state === "sending" ? t("Sūta…") : institution ? t("Rezervēt") : form.program === NO_PROGRAM ? t("Rezervēt telpas") : t("Pieteikt ballīti")}
          </button>
        </div>
      </aside>
    </form>
  );
}
