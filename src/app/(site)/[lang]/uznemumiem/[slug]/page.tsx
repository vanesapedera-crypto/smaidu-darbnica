import { getLocale, setLocale } from "@/lib/i18n/server";
import { asLocale, localePath } from "@/lib/i18n/config";
import { notFound, permanentRedirect } from "next/navigation";
import ServiceDetail from "@/components/site/ServiceDetail";
import { getAlbumImages, getService, getServices, getSettings } from "@/lib/content/queries";
import { pageMetadata } from "@/lib/seo";

export const revalidate = 3600;

type Props = { params: Promise<{ slug: string; lang: string }> };

// Visas pakalpojumu lapas tiek ģenerētas iepriekš (statiski); jaunas — pēc pieprasījuma
export async function generateStaticParams() {
  const services = await getServices("business");
  return services.map((s) => ({ slug: s.slug }));
}

/**
 * Meklētājiem (latviski): virsraksts un apraksts ar vārdiem, ko cilvēki meklē Google
 * (piem. "lielformāta spēles pasākumam", "bērnu zona pasākumam"). Ja panelī ievadīts SEO virsraksts — tas svarīgāks.
 */
const SEO_LV: Record<string, { title: string; description: string }> = {
  "lielformata-speles": {
    title: "Lielformāta spēles pasākumiem un komandu sacensībām",
    description: "Lielformāta spēļu noma ar vadītāju uzņēmumu pasākumiem, komandas saliedēšanai, pilsētas svētkiem un sporta dienām visā Latvijā. Uzstādām, vadām un skaitām punktus.",
  },
  "mazulu-zona": {
    title: "Bērnu zona pasākumam — mazuļu rotaļu zona",
    description: "Bērnu un mazuļu rotaļu zona pasākumiem: mīkstie kluči, piepūšamās atrakcijas un milzu ziepju burbuļi. Uzņēmumu pasākumiem un pilsētas svētkiem visā Latvijā.",
  },
  "radosas-darbnicas": {
    title: "Radošās darbnīcas pasākumiem visā Latvijā",
    description: "Radošās darbnīcas uzņēmumu pasākumiem, pilsētas svētkiem, skolām un bērnudārziem — Ziemassvētku rotājumi, piparkūku krāsošana, rotaslietas, slaims. Pieprasiet piedāvājumu.",
  },
  "pasakumu-organizesana": {
    title: "Pasākumu organizēšana un vadīšana uzņēmumiem",
    description: "Uzņēmumu pasākumu, pilsētas svētku un ģimenes dienu organizēšana no idejas līdz noslēgumam — scenārijs, vadītājs, programma un izklaides. Pasākumu aģentūra Tukumā, visā Latvijā.",
  },
  "sejas-apgleznosana": {
    title: "Sejas apgleznošana pasākumiem un svētkiem",
    description: "Sejas apgleznošana un glitera tetovējumi uzņēmumu pasākumiem, pilsētas svētkiem un festivāliem. Drošas kosmētiskās krāsas, vairāki mākslinieki lieliem pasākumiem.",
  },
  "putu-ballite": {
    title: "Putu ballīte pasākumiem un pilsētas svētkiem",
    description: "Putu ballītes noma uzņēmumu pasākumiem, pilsētas svētkiem un ģimenes dienām — aktīva ballīte putās ar mūziku un vadītāju visā Latvijā.",
  },
  "sporta-speles": {
    title: "Sporta diena un komandas saliedēšana uzņēmumiem",
    description: "Sporta dienas, stafetes un komandas saliedēšanas spēles uzņēmumiem, skolām un pašvaldībām — ar tiesnešiem, inventāru, lielformāta spēlēm un apbalvošanu.",
  },
};

export async function generateMetadata({ params }: Props) {
  setLocale(asLocale((await params).lang));
  const { slug } = await params;
  const service = await getService("business", slug);
  if (!service) return {};
  return pageMetadata({
    path: `/uznemumiem/${slug}`,
    title: service.seoTitle || (getLocale() === "lv" ? SEO_LV[slug]?.title : undefined) || service.title,
    description: service.seoDescription || (getLocale() === "lv" ? SEO_LV[slug]?.description : undefined) || service.excerpt,
    image: service.heroImage,
  });
}

export default async function ServicePage({ params }: Props) {
  setLocale(asLocale((await params).lang));
  const { slug } = await params;
  // Izrādēm ir sava lapa
  if (slug === "izrades") permanentRedirect(localePath(getLocale(), "/izrades"));
  const [service, settings] = await Promise.all([getService("business", slug), getSettings()]);
  if (!service) notFound();

  // Galerijas albumi + albums ar pakalpojuma adresi (attēli, kas pievienoti panelī pie pakalpojuma)
  const images = await getAlbumImages([...new Set([...service.albums, service.slug])], 12);

  return (
    <ServiceDetail
      service={service}
      images={images}
      settings={settings}
    />
  );
}
