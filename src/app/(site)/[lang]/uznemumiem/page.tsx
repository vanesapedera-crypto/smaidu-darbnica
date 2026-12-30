import { getLocale, getT, setLocale } from "@/lib/i18n/server";
import { asLocale } from "@/lib/i18n/config";
import { longestWord } from "@/components/site/FitTitle";
import ServiceCard from "@/components/site/ServiceCard";
import { CtaBand, Partners } from "@/components/site/sections";
import { PLAY_PAGE, SummerFeature } from "@/components/site/SummerFeature";
import { XmasFeature, XmasStrip } from "@/components/site/XmasFeature";
import { StageHeading, StageHero } from "@/components/site/stage";
import { ButtonLink, Container, Section } from "@/components/site/ui";
import { PLAY, SUMMER_BUSINESS_TEXT } from "@/lib/content/defaults/summer";
import { getClients, getServices, getSettings } from "@/lib/content/queries";
import { pageMetadata } from "@/lib/seo";
import { businessHref } from "@/lib/utils";

export const revalidate = 3600;

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }) {
  const t = getT();
  setLocale(asLocale((await params).lang));
  return pageMetadata({
    path: "/uznemumiem",
    title: getLocale() === "lv" ? "Pasākumi uzņēmumiem, pašvaldībām un pilsētas svētkiem" : t("Pasākumi uzņēmumiem un pašvaldībām"),
    description:
      t("Lielformāta spēles, radošās darbnīcas, pasākumu vadīšana un organizēšana, mazuļu zona, sejas apgleznošana, putu ballīte, sporta spēles un izrādes uzņēmumiem visā Latvijā."),
  });
}

/**
 * Lapa "Uzņēmumiem": īsi un konkrēti — galvene, piedāvājumu kartītes (viens režģis),
 * klientu logotipi un kontakti. Pakalpojumi un to secība — panelī "Pakalpojumi".
 */
export default async function BusinessPage({ params }: { params: Promise<{ lang: string }> }) {
  const t = getT();
  setLocale(asLocale((await params).lang));
  const [services, settings, clients] = await Promise.all([getServices("business"), getSettings(), getClients()]);
  const { business, contact, home } = settings;
  // Vasarā izrāžu vietā — rotaļuzvedumi
  const cards = services.map((s) =>
    home.summerEnabled && s.slug === "izrades"
      ? { service: { ...s, title: t(PLAY.title), excerpt: t(PLAY.text), heroImage: PLAY.image }, href: PLAY_PAGE }
      : { service: s, href: businessHref(s.slug) },
  );

  return (
    <>
      <StageHero
        eyebrow={t("Uzņēmumiem · pašvaldībām · skolām")}
        title={business.heroTitle}
        highlight={business.heroHighlight}
        text={home.summerEnabled ? t(SUMMER_BUSINESS_TEXT) : business.heroText}
        crumbs={[{ name: t("Uzņēmumiem"), path: "/uznemumiem" }]}
        photos={[{ src: business.heroImage, caption: t("Pasākums") }]}
      >
        <ButtonLink href="/kontakti#pieprasijums" size="lg" arrow>
          {t("Pieprasīt piedāvājumu")}
        </ButtonLink>
        <ButtonLink href="#piedavajumi" size="lg" variant="ghostLight">
          {t("Ko piedāvājam")}
        </ButtonLink>
      </StageHero>

      {/* Visi piedāvājumi vienā režģī */}
      <Section id="piedavajumi" className="scroll-mt-20">
        <Container>
          <StageHeading eyebrow={t("{n} piedāvājumi", { n: services.length })} title={t("Ko varam")} highlight={t("piedāvāt")} className="mb-12" />
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {cards.map((c, i) => (
              <ServiceCard key={c.service.slug} service={c.service} href={c.href} index={i} fit={longestWord(cards.map((x) => x.service.title))} />
            ))}
          </div>
        </Container>
      </Section>

      {/* Sezonas bloks: vasara vai Ziemassvētki (slēdži — Sākumlapa) */}
      {home.summerEnabled ? (
        <>
          <SummerFeature home={home} />
          {/* Ziemas piedāvājums paliek atrodams arī vasarā */}
          <XmasStrip />
        </>
      ) : <XmasFeature home={home} services={services} />}

      <Partners items={clients} />

      <CtaBand
        title={t("Plānojat pasākumu?")}
        text={t("Pastāstiet par savu ideju — ieteiksim piemērotāko programmu un sagatavosim piedāvājumu.")}
        contact={contact}
      />
    </>
  );
}
