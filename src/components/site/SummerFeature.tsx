import { ArrowUpRight, Check } from "lucide-react";
import Link from "@/components/site/Link";
import { PLAY, SUMMER_OFFERS, SUMMER_PROGRAMS } from "@/lib/content/defaults/summer";
import type { HomeSettings, Service } from "@/lib/content/types";
import { getT } from "@/lib/i18n/server";
import { businessHref } from "@/lib/utils";
import FitTitle, { longestWord } from "./FitTitle";
import Photo from "./Photo";
import { ServiceIcon } from "./icons";
import { Smile, StageHeading } from "./stage";
import { ButtonLink, Container, Section } from "./ui";

/*
 * Vasaras sezonas bloki. Slēdzis: Sākumlapa → "Rādīt vasaras reklāmu" (home.summerEnabled).
 * Kamēr vasara ir ieslēgta, Ziemassvētku reklāmu nerāda.
 *  - SummerBanner: reklāma sākumlapā
 *  - SummerFeature: bloks lapā "Uzņēmumiem" (bez kartītēm — pakalpojumi jau ir režģī virs tā)
 *  - SummerOffers, SummerPrograms: lapai /uznemumiem/vasara (rāda visu gadu)
 */

export const SUMMER_PAGE = "/uznemumiem/vasara";
/** Pieprasījuma formā uzreiz izvēlēts "Vasaras piedāvājums" (sk. EXTRA_OPTIONS lapā "Kontakti") */
export const SUMMER_INQUIRY = "/kontakti?pakalpojums=vasaras-piedavajums#pieprasijums";

/** Rotaļuzvedumu bloks lapā "Izrādes" un pieprasījums par tiem */
export const PLAY_PAGE = "/izrades#rotaluzvedumi";
const PLAY_INQUIRY = "/kontakti?pakalpojums=rotaluzvedums#pieprasijums";

export function SummerBanner({ home }: { home: HomeSettings }) {
  const t = getT();
  if (!home.summerEnabled) return null;
  return (
    <section aria-label={home.summerEyebrow} className="py-12 md:py-16">
      <Container>
        <Link
          href={SUMMER_PAGE}
          data-reveal
          className="group relative isolate grid grid-cols-1 items-center gap-6 overflow-hidden rounded-[2rem] bg-brand p-6 text-ink sm:p-8 md:grid-cols-[180px_minmax(0,1fr)] md:gap-8 md:p-10 lg:grid-cols-[180px_minmax(0,1fr)_auto]"
        >
          <Smile className="absolute -top-10 right-6 -z-10 w-64 text-white/25" />
          <div className="relative hidden aspect-square w-[180px] -rotate-3 overflow-hidden rounded-2xl border-[6px] border-white transition-transform duration-500 group-hover:rotate-0 md:block">
            <Photo src={home.summerPhoto} alt="" fill sizes="180px" className="object-cover" />
          </div>
          <div className="min-w-0">
            <p className="inline-flex rounded-full bg-ink px-3.5 py-1 text-xs font-extrabold tracking-[0.12em] text-white uppercase">{home.summerEyebrow}</p>
            <h2 className="display mt-4 text-2xl sm:text-3xl md:text-4xl">{home.summerTitle}</h2>
            <p className="mt-3 max-w-2xl leading-7">{home.summerShort}</p>
          </div>
          <span className="inline-flex h-14 items-center justify-center rounded-full bg-ink px-7 font-extrabold whitespace-nowrap text-white transition-transform group-hover:translate-x-1 md:col-start-2 md:justify-self-start lg:col-start-auto">
            {t("Vasaras piedāvājumi →")}
          </span>
        </Link>
      </Container>
    </section>
  );
}

export function SummerFeature({ home }: { home: HomeSettings }) {
  const t = getT();
  if (!home.summerEnabled) return null;
  return (
    <section id="vasara" aria-labelledby="vasara-virsraksts" className="relative isolate scroll-mt-20 overflow-hidden bg-brand py-16 text-ink md:py-24">
      <Smile className="absolute -bottom-24 -left-16 -z-10 w-80 text-white/25 md:w-[28rem]" />
      <Container className="grid grid-cols-1 items-center gap-12 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
        <div data-reveal>
          <p className="inline-flex rounded-full bg-ink px-4 py-1.5 text-xs font-extrabold tracking-[0.12em] text-white uppercase">{home.summerEyebrow}</p>
          <h2 id="vasara-virsraksts" className="display mt-6 text-[length:min(2.25rem,9vw)] sm:text-5xl lg:text-6xl">
            {t("Vasaras piedāvājumi")}
          </h2>
          <p className="mt-6 max-w-xl text-lg leading-8">{home.summerText}</p>
          <div className="mt-10 flex flex-wrap gap-3">
            <ButtonLink href={SUMMER_PAGE} size="lg" variant="dark" arrow>
              {t("Skatīt vasaras programmu")}
            </ButtonLink>
            <ButtonLink href={SUMMER_INQUIRY} size="lg" variant="outlineDark">
              {t("Pieprasīt piedāvājumu")}
            </ButtonLink>
          </div>
        </div>
        <div data-reveal className="relative aspect-[4/3] overflow-hidden rounded-[1.75rem] lg:aspect-[5/4]">
          <Photo src={home.summerPhoto} alt="" fill sizes="(min-width: 1024px) 45vw, 100vw" className="object-cover" />
        </div>
      </Container>
    </section>
  );
}

/** Piedāvājumu kartītes. Ja panelī pakalpojums ir paslēpts, tā kartīti nerāda. */
export function SummerOffers({ services }: { services: Service[] }) {
  const t = getT();
  const cards = SUMMER_OFFERS.flatMap((o) => {
    if (!o.slug) return [{ ...o, title: t(o.title ?? ""), icon: o.icon ?? "Sun", href: PLAY_PAGE }];
    const s = services.find((x) => x.slug === o.slug);
    return s ? [{ ...o, title: s.title, icon: s.icon, href: businessHref(s.slug) }] : [];
  });
  const fit = longestWord(cards.map((c) => c.title));
  return (
    <Section id="piedavajumi" tone="surface" className="scroll-mt-20">
      <Container>
        <div data-reveal className="mb-12">
          <h2 className="display text-3xl sm:text-4xl md:text-5xl">{t("Ko piedāvājam vasarā")}</h2>
        </div>
        <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map((c, i) => (
            <li key={c.title} data-reveal style={{ "--reveal-delay": `${(i % 4) * 90}ms` } as React.CSSProperties}>
              <Link href={c.href} className="group relative isolate flex aspect-[4/5] flex-col justify-end overflow-hidden rounded-[1.75rem] bg-ink p-6 text-white">
                <Photo
                  src={c.image}
                  alt=""
                  fill
                  sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
                  className="-z-20 object-cover transition-transform duration-700 ease-out-soft group-hover:scale-105"
                />
                <div className="absolute inset-0 -z-10 bg-linear-to-t from-ink via-ink/55 to-ink/0" aria-hidden />
                <span className="absolute top-6 left-6 grid size-12 place-items-center rounded-full bg-brand text-ink shadow-lg">
                  <ServiceIcon name={c.icon} className="size-5" />
                </span>
                <ArrowUpRight className="absolute top-8 right-6 size-6 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />
                <FitTitle max="1.4rem" fit={fit}>{c.title}</FitTitle>
                <p className="mt-3 leading-7 text-white/85">{t(c.text)}</p>
              </Link>
            </li>
          ))}
        </ul>
      </Container>
    </Section>
  );
}

/** Lapā "Izrādes" vasaras sezonā: vasarā piedāvājam rotaļuzvedumus, izrādes — ziemā */
export function SummerPlay() {
  const t = getT();
  return (
    <section id="rotaluzvedumi" className="scroll-mt-20 pt-16 md:pt-24">
      <Container className="grid grid-cols-1 items-center gap-10 lg:grid-cols-2 lg:gap-16">
        <div data-reveal className="relative aspect-[3/2] overflow-hidden rounded-[1.75rem]">
          <Photo src={PLAY.image} alt="" fill sizes="(min-width: 1024px) 50vw, 100vw" className="object-cover" />
        </div>
        <div data-reveal>
          <h2 className="display text-[length:min(1.875rem,8vw)] sm:text-4xl xl:text-5xl">{t("Vasarā — rotaļuzvedumi")}</h2>
          <p className="mt-5 max-w-xl text-lg leading-8 text-ink-soft">
            {t("Vasaras pasākumiem izrāžu vietā piedāvājam rotaļuzvedumus. Pastāstiet pasākuma tematiku, un izveidosim tai piemērotu uzvedumu.")}
          </p>
          <ButtonLink href={PLAY_INQUIRY} size="lg" variant="dark" arrow className="mt-8">
            {t("Pieteikt rotaļuzvedumu")}
          </ButtonLink>
        </div>
      </Container>
    </section>
  );
}

/** Programmu piemēri: kā piedāvājumus salikt vienā pasākumā */
export function SummerPrograms() {
  const t = getT();
  return (
    <Section>
      <Container>
        <StageHeading
          title={t("Kā to var")}
          highlight={t("salikt kopā")}
          text={t("Trīs piemēri. Programmu pielāgojam jūsu cilvēkiem, vietai un dienas garumam.")}
          className="mb-12"
        />
        <ul className="grid gap-5 lg:grid-cols-3">
          {SUMMER_PROGRAMS.map((p) => (
            <li key={p.title} data-reveal className="flex flex-col rounded-[1.75rem] bg-surface p-7 sm:p-8">
              <h3 className="display text-xl sm:text-2xl">{t(p.title)}</h3>
              <p className="mt-3 text-lg text-ink-soft">{t(p.text)}</p>
              <ul className="mt-6 space-y-3 border-t border-ink/10 pt-6">
                {p.items.map((item) => (
                  <li key={item} className="flex items-start gap-3 font-bold">
                    <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-brand">
                      <Check className="size-3.5" strokeWidth={3} aria-hidden />
                    </span>
                    {t(item)}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </Container>
    </Section>
  );
}
