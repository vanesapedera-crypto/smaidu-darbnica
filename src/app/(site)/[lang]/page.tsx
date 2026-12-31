import { getLocale, getT, setLocale } from "@/lib/i18n/server";
import { asLocale } from "@/lib/i18n/config";
import { longestWord } from "@/components/site/FitTitle";
import { HomePlanning } from "@/components/site/EventPlanning";
import HeroVideo from "@/components/site/HeroVideo";
import Photo from "@/components/site/Photo";
import { SummerBanner } from "@/components/site/SummerFeature";
import { XmasBanner } from "@/components/site/XmasFeature";
import { DoorCard, LineTitle } from "@/components/site/motion";
import { heroLayoutClass } from "@/components/site/stage";
import { ButtonLink, Container } from "@/components/site/ui";
import { PLAY_DOOR, SUMMER_HERO_FRAMES, SUMMER_HERO_VIDEO } from "@/lib/content/defaults/summer";
import { getSettings } from "@/lib/content/queries";
import { pageMetadata } from "@/lib/seo";

export const revalidate = 3600;

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }) {
  setLocale(asLocale((await params).lang));
  return pageMetadata({
    path: "/",
    // Latviski — galvenā frāze, pēc kuras gribam būt atrodami. Šeit, nevis iestatījumos, lai datubāzes vecais teksts to nepārraksta.
    title: getLocale() === "lv" ? "Pasākumu organizēšana visā Latvijā" : undefined,
    description:
      getLocale() === "lv"
        ? "Organizējam un vadām pasākumus visā Latvijā: uzņēmumu svētki, sporta spēles, lielformāta spēles, radošās darbnīcas un pilsētas svētki."
        : undefined,
  });
}

/**
 * Sākumlapa ("Skatuve" + 3D kustība):
 *  1) galvene ar vienu lielu fotogrāfiju pa visu platumu (parallakse ritinot);
 *  2) četras sadaļas — 3D kartītes;
 *  3) sezonas reklāma.
 */
export default async function HomePage({ params }: { params: Promise<{ lang: string }> }) {
  const t = getT();
  setLocale(asLocale((await params).lang));
  const { home } = await getSettings();
  // Viena galvenes fotogrāfija (panelī: Sākumlapa → "Galvenes fotogrāfija")
  // Vasaras sezonā — vasaras bilde
  const seasonal = home.summerEnabled ? home.summerHero : "";
  const photo = seasonal ? { src: seasonal } : home.heroPoster ? { src: home.heroPoster } : home.heroPhotos[0];

  // Vasarā izrāžu nav — kartītes "Izrādes" vietā ir "Rotaļuzvedumi"
  const doors = home.doors.map((d) =>
    home.summerEnabled && d.href === "/izrades" ? { ...PLAY_DOOR, tag: t(PLAY_DOOR.tag), title: t(PLAY_DOOR.title), text: t(PLAY_DOOR.text) } : d,
  );

  return (
    <>
      {/* 1. Galvene: viena liela fotogrāfija pa visu platumu, teksts virs tās.
          Augstums — pēc ekrāna (600–900 px), bet zemā logā galvene izstiepjas līdz ar tekstu (nekas netiek nogriezts). */}
      <section data-scroll className={`home-hero relative isolate flex min-h-[max(600px,min(calc(100svh-5rem),900px))] items-end overflow-hidden bg-ink text-white ${heroLayoutClass} ${seasonal ? "hero-bright" : ""}`}>
        {photo && (
          // Parallakse: bilde ritinot kustas lēnāk par lapu; viegla "ietālināšanās" ielādē
          // Bilde iet tikai 30 px pāri malām — jo mazāk to palielina, jo asāka tā ir
          <div className="hero-photo parallax absolute inset-x-0 -z-20" style={{ top: -30, bottom: -30, ...({ "--speed": "60px" } as React.CSSProperties) }}>
            {home.summerEnabled ? (
              // Vasarā — kadri no video, kas lēni mainās; virs tiem parādās pats video, kad tas ielādējies
              <div className="hero-frames">
                {SUMMER_HERO_FRAMES.map((src, i) => (
                  <Photo key={src} src={src} alt="" fill preload={i === 0} sizes="100vw" quality={85} className="object-cover" style={{ "--i": i } as React.CSSProperties} />
                ))}
              </div>
            ) : (
              <Photo src={photo.src} alt="" fill preload sizes="100vw" quality={85} className="animate-hero-zoom object-cover" />
            )}
            {home.summerEnabled && <HeroVideo {...SUMMER_HERO_VIDEO} />}
          </div>
        )}
        <div aria-hidden className="hero-shade absolute inset-0 -z-10 bg-linear-to-r from-ink/90 via-ink/55 to-ink/10" />
        <div aria-hidden className="hero-floor absolute inset-x-0 bottom-0 -z-10 h-1/2 bg-linear-to-t from-ink/80 to-transparent" />

        <Container className="pt-12 pb-16 md:pb-24">
          <div className="max-w-3xl">
            <p className="fade-up mb-5 text-sm font-extrabold tracking-[0.14em] text-brand uppercase [--d:50ms]">
              {home.summerEnabled || home.xmasEnabled
                ? `${home.summerEnabled ? home.summerEyebrow : home.xmasEyebrow} · ${t("rezervācijas atvērtas")}`
                : home.heroEyebrow}
            </p>
            <LineTitle
              className="text-[2.6rem] sm:text-6xl lg:text-7xl xl:text-[5.6rem]"
              lines={[
                home.heroTitle,
                <>
                  {home.heroHighlight && <span className="sticker-light">{home.heroHighlight}</span>} {home.heroAfter}
                </>,
              ]}
            />
            {/* Telefonā — īsākā teksta versija (ja tāda ir), lielākos ekrānos — pilnais teksts (sk. globals.css) */}
            <p className="fade-up mt-7 max-w-xl text-lg leading-8 text-white/85 [--d:550ms] md:text-xl md:leading-9">
              {seasonal && home.heroTextMobile ? (
                // Vasaras galvenē virs video — īsākais teksts visos ekrānos
                home.heroTextMobile
              ) : home.heroTextMobile ? (
                <>
                  <span className="narrow-only">{home.heroTextMobile}</span>
                  <span className="wide-only">{home.heroText}</span>
                </>
              ) : (
                home.heroText
              )}
            </p>
            <div className="fade-up mt-9 flex flex-wrap gap-3 [--d:700ms]">
              <ButtonLink href="/uznemumiem" size="lg" arrow>
                {t("Uzņēmumiem")}
              </ButtonLink>
              <ButtonLink href="/telpu-noma" size="lg" variant="ghostLight">
                {t("Telpu noma")}
              </ButtonLink>
            </div>
          </div>
        </Container>
      </section>

      {/* 2. Sadaļas — 3D kartītes */}
      <section aria-labelledby="sadalas" className="py-16 md:py-24">
        {/* Platāks par pārējām sadaļām (lielā ekrānā), lai kartītes ir lielākas */}
        <Container className="max-w-[96rem]">
          <div data-reveal className="mb-12 md:mb-16">
            <p className="mb-4 text-sm font-extrabold tracking-[0.14em] text-ink-soft uppercase">{t("Sadaļas")}</p>
            <h2 id="sadalas" className="display text-4xl sm:text-5xl md:text-6xl">
              {t("Ko pie mums")} <span className="sticker">{t("atradīsiet")}</span>
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {doors.map((d, i) => (
              <DoorCard key={d.href} {...d} index={i} fit={longestWord(doors.map((x) => x.title))} />
            ))}
          </div>
        </Container>
      </section>

      {home.summerEnabled ? <SummerBanner home={home} /> : <XmasBanner home={home} />}

      <HomePlanning />
    </>
  );
}
