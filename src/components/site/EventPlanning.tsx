import { ArrowRight } from "lucide-react";
import Link from "@/components/site/Link";
import { getT } from "@/lib/i18n/server";
import Photo from "./Photo";
import { StageHeading } from "./stage";
import { ButtonLink, Container, Section } from "./ui";

/*
 * Saturs par pasākumu organizēšanu — galvenā frāze, pēc kuras lapai jābūt atrodamai Google ("pasākumu organizēšana").
 *  - HomePlanning: bloks sākumlapā
 *  - PlanningDetails: lapā /uznemumiem/pasakumu-organizesana
 * Tekstus maina šeit; angļu tulkojumi — src/lib/i18n/content/en.json.
 */

const PLANNING_PAGE = "/uznemumiem/pasakumu-organizesana";

/** Mūsu pasākumi dažādās Latvijas vietās (jaunu pievieno šeit). `role` — ko tajā darījām, ja nerīkojām visu pasākumu */
const EVENTS: { title: string; place: string; image: string; role?: string }[] = [
  { title: "Vizium 1. gada jubileja", place: "Ventspils", image: "/media/vizium-jubileja/vizium-jubileja-09.webp" },
  { title: "Stiga RM meža dienas", place: "Ogres Zilie kalni", role: "Bērnu zona", image: "/media/stiga-meza-dienas/stiga-meza-dienas-02.webp" },
  { title: "Dobeles pilsētas svētki", place: "Dobele", role: "Bērnu zona", image: "/media/dobeles-pilsetas-svetki-2026/dobeles-pilsetas-svetki-2026-05.webp" },
  { title: "Valpurģu nakts", place: "Tērvete", role: "Bērnu zona", image: "/media/valpurgu-nakts-tervete-2026/valpurgu-nakts-tervete-2026-10.webp" },
  { title: "Tukuma Rožu svētki", place: "Tukums", role: "Bērnu zona", image: "/media/tukuma-rozu-svetki-2025/tukuma-rozu-svetki-2025-08.webp" },
];

const TYPES = [
  {
    title: "Uzņēmumu pasākumi",
    text: "Jubilejas, klientu un partneru dienas, atvēršanas svētki un darbinieku ģimenes dienas.",
    href: "/uznemumiem",
  },
  {
    title: "Sporta spēles un komandas dienas",
    text: "Stafetes un lielformāta spēles ar tiesnešiem, punktu skaitīšanu un apbalvošanu.",
    href: "/uznemumiem/sporta-speles",
  },
  {
    title: "Pilsētas un novada svētki",
    text: "Radošās darbnīcas, mazuļu zona, sejas apgleznošana, putu ballīte un rotaļuzvedumi.",
    href: "/uznemumiem/vasara",
  },
  {
    title: "Ziemassvētku pasākumi",
    text: "Izrādes uz skatuves, rūķi, Ziemassvētku vecītis un egles iedegšana.",
    href: "/uznemumiem/ziemassvetki",
  },
];

function EventCards() {
  const t = getT();
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-5">
      {EVENTS.map((e) => (
        <li key={e.title} data-reveal>
          <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-ink/10">
            <Photo src={e.image} alt={`${t(e.title)}, ${t(e.place)}`} fill sizes="(min-width: 1024px) 20vw, (min-width: 640px) 33vw, 50vw" className="object-cover" />
            {e.role && <span className="absolute top-3 left-3 rounded-full bg-brand px-3 py-1.5 text-xs font-extrabold text-ink">{t(e.role)}</span>}
          </div>
          <h3 className="mt-3 leading-snug font-extrabold">{t(e.title)}</h3>
          <p className="text-sm text-ink-soft">{t(e.place)}</p>
        </li>
      ))}
    </ul>
  );
}

export function HomePlanning() {
  const t = getT();
  return (
    <Section tone="surface">
      <Container>
        <StageHeading
          title={t("Pasākumu organizēšana")}
          highlight={t("visā Latvijā")}
          text={t("Organizējam un vadām uzņēmumu pasākumus, sporta spēles, pilsētas svētkus un ģimenes dienas. Izdomājam programmu, atbraucam ar savu komandu un inventāru un vadām pasākumu līdz pašām beigām.")}
          className="mb-10"
        />
        <EventCards />
        <ButtonLink href={PLANNING_PAGE} size="lg" variant="dark" arrow className="mt-10">
          {t("Kā organizējam pasākumus")}
        </ButtonLink>
      </Container>
    </Section>
  );
}

export function PlanningDetails() {
  const t = getT();
  return (
    <>
      <Section>
        <Container>
          <StageHeading
            title={t("Kādus pasākumus")}
            highlight={t("organizējam")}
            text={t("Pasākumu organizēšanu uzņemamies pilnībā vai palīdzam ar daļu no tās, piemēram, tikai ar vadīšanu vai bērnu programmu. Braucam pie klientiem visā Latvijā.")}
            className="mb-12"
          />
          <ul className="grid gap-5 sm:grid-cols-2">
            {TYPES.map((x) => (
              <li key={x.title} data-reveal>
                <Link href={x.href} className="group flex h-full flex-col rounded-[1.75rem] bg-surface p-7 transition-colors hover:bg-brand sm:p-8">
                  <h3 className="display text-xl sm:text-2xl">{t(x.title)}</h3>
                  <p className="mt-3 flex-1 text-lg leading-8 text-ink-soft group-hover:text-ink">{t(x.text)}</p>
                  <ArrowRight className="mt-5 size-6 transition-transform group-hover:translate-x-1" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </Container>
      </Section>
      <Section tone="surface">
        <Container>
          <StageHeading title={t("Kur esam")} highlight={t("strādājuši")} className="mb-10" />
          <EventCards />
          <p className="mt-12 max-w-3xl text-lg leading-8">
            {t("Pasākumu vislabāk pieteikt 3–6 nedēļas iepriekš, bet jūnijā un decembrī — vēl agrāk. Strādājam ar līgumu un rēķinu, ceļa izdevumus aprēķinām pēc pasākuma adreses. Cenu piedāvājumu sagatavojam vienas darba dienas laikā.")}
          </p>
        </Container>
      </Section>
    </>
  );
}
