import { getLocale, getT, setLocale } from "@/lib/i18n/server";
import { asLocale } from "@/lib/i18n/config";
import PhotoReel from "@/components/site/PhotoReel";
import { SUMMER_INQUIRY, SUMMER_PAGE, SummerOffers, SummerPrograms } from "@/components/site/SummerFeature";
import { CtaBand, FaqList, Partners } from "@/components/site/sections";
import { StageHeading, StageHero } from "@/components/site/stage";
import { ButtonLink, Container, Section } from "@/components/site/ui";
import { SUMMER_FAQ, SUMMER_PHOTOS } from "@/lib/content/defaults/summer";
import { mediaInfo } from "@/lib/content/media";
import { getClients, getServices, getSettings } from "@/lib/content/queries";
import { pageMetadata } from "@/lib/seo";

export const revalidate = 3600;

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }) {
  const t = getT();
  setLocale(asLocale((await params).lang));
  const { home } = await getSettings();
  return pageMetadata({
    path: SUMMER_PAGE,
    // Latviski — vārdi, ko uzņēmumi meklē Google
    title: getLocale() === "lv" ? "Vasaras pasākumi uzņēmumiem — sporta spēles un ģimenes dienas" : t("Vasaras pasākumi uzņēmumiem"),
    description: home.summerText,
    image: home.summerPhoto,
  });
}

/**
 * Lapa "Vasaras pasākumi uzņēmumiem". Pieejama visu gadu — arī tad, kad vasaras reklāma ir izslēgta.
 * Kartītes, programmu piemēri, jautājumi un bildes: src/lib/content/defaults/summer.ts.
 */
export default async function SummerBusinessPage({ params }: { params: Promise<{ lang: string }> }) {
  const t = getT();
  setLocale(asLocale((await params).lang));
  const [{ contact, home }, services, clients] = await Promise.all([getSettings(), getServices("business"), getClients()]);

  const photos = SUMMER_PHOTOS.map(({ src, caption }) => {
    const info = mediaInfo(src);
    return { src, alt: t(caption), caption: t(caption), width: info?.width ?? null, height: info?.height ?? null, blur: info?.blur ?? null };
  });

  return (
    <>
      <StageHero
        eyebrow={home.summerEyebrow}
        title={t("Vasaras pasākumi")}
        highlight={t("uzņēmumiem")}
        text={home.summerText}
        crumbs={[
          { name: t("Uzņēmumiem"), path: "/uznemumiem" },
          { name: t("Vasaras pasākumi uzņēmumiem"), path: SUMMER_PAGE },
        ]}
        photos={[{ src: home.summerPhoto }]}
      >
        <ButtonLink href={SUMMER_INQUIRY} size="lg" arrow>
          {t("Pieprasīt piedāvājumu")}
        </ButtonLink>
        <ButtonLink href="#piedavajumi" size="lg" variant="ghostLight">
          {t("Ko piedāvājam")}
        </ButtonLink>
      </StageHero>

      <SummerOffers services={services} />
      <SummerPrograms />

      <section className="overflow-hidden bg-surface pt-20 pb-12 md:pt-28">
        <Container>
          <StageHeading title={t("No mūsu")} highlight={t("pasākumiem")} />
        </Container>
        <PhotoReel images={photos} />
      </section>

      <Section>
        <Container className="max-w-4xl">
          <FaqList items={SUMMER_FAQ.map((f) => ({ question: t(f.question), answer: t(f.answer) }))} title="Pirms piesakāt" />
        </Container>
      </Section>

      <Partners items={clients} />

      <CtaBand
        title={t("Plānojat vasaras pasākumu?")}
        text={t("Uzrakstiet datumu, vietu un aptuveno cilvēku skaitu — ieteiksim programmu un sagatavosim piedāvājumu.")}
        contact={contact}
        href={SUMMER_INQUIRY}
      />
    </>
  );
}
