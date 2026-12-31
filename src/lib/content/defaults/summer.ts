/**
 * Lapas "Vasaras pasākumi uzņēmumiem" (/uznemumiem/vasara) saturs.
 * Tekstus un bildes maina šeit; angļu tulkojumi — src/lib/i18n/content/en.json (atslēga = latviskais teksts).
 * Sezonas slēdzis un etiķete ("Vasara 2027") — settings.ts, lauki summer….
 */

export type SummerOffer = {
  /** Pakalpojuma adrese — nosaukumu, ikonu un saiti ņem no pakalpojuma */
  slug?: string;
  /** Nosaukums un ikona, ja piedāvājumam nav savas pakalpojuma lapas */
  title?: string;
  icon?: string;
  text: string;
  image: string;
};

/**
 * Vasarā izrāžu nav — ir rotaļuzvedumi, ko veido pēc pasākuma tematikas.
 * Teksti ir šeit (nevis iestatījumos), lai datubāzē saglabātais vecais teksts par vasaras izrādēm tos nepārraksta.
 */
export const PLAY = {
  title: "Rotaļuzvedums",
  text: "Uzvedums bērniem, ko veidojam pēc jūsu pasākuma tematikas.",
  image: "/media/smaidu-darbnica/smaidu-darbnica-01.webp",
};
/** Sākumlapas kartīte "Izrādes" vasaras sezonā (ziemā — parastā kartīte no iestatījumiem) */
export const PLAY_DOOR = { tag: "Rotaļuzvedumi", title: "Rotaļuzvedumi bērniem", text: PLAY.text, image: PLAY.image, href: "/izrades#rotaluzvedumi" };
/** Lapas "Uzņēmumiem" ievads vasaras sezonā */
export const SUMMER_BUSINESS_TEXT =
  "Lielformāta spēles, radošās darbnīcas, mazuļu zona, sejas apgleznošana, putu ballīte, sporta spēles un rotaļuzvedumi — kā arī pasākuma vadīšana un organizēšana.";

/** Sākumlapas galvenes video vasarā: YouTube video ID un posms sekundēs (0:12–1:32; sākumā video ir melns, beigās — sponsoru logo), kas atkārtojas bez skaņas */
/** `file` — savs video fails, piem. "/media/video/vasara.mp4" ; kamēr tukšs, rāda YouTube posmu */
export const SUMMER_HERO_VIDEO = { file: "", poster: "", id: "HFTc7zIuO0E", start: 12, end: 92 };
/** Kadri no tā paša video — mainās galvenē, kamēr video ielādējas (vai ja telefons to neatļauj, piem. mazas enerģijas režīmā) */
export const SUMMER_HERO_FRAMES = [1, 2, 3, 4].map((n) => `/media/hero-video/kadrs-${n}.webp`);

/** Ko piedāvājam vasarā (kartītes) */
export const SUMMER_OFFERS: SummerOffer[] = [
  {
    slug: "sporta-speles",
    text: "Stafetes un sacensības komandām — ar tiesnešiem, inventāru un apbalvošanu.",
    image: "/media/uznemumiem-sporta-speles/sporta-speles-03.webp",
  },
  {
    slug: "lielformata-speles",
    text: "Atvedam un uzstādām spēles zālienā vai laukumā, vadām tās un skaitām punktus.",
    image: "/media/lielformata-speles/lielformata-speles-06.webp",
  },
  {
    slug: "putu-ballite",
    text: "Putas un mūzika brīvā dabā — labs dienas noslēgums ģimenēm ar bērniem.",
    image: "/media/uznemumiem-putu-ballite/putas-04.webp",
  },
  {
    slug: "radosas-darbnicas",
    text: "Bērni un pieaugušie paši izgatavo suvenīru, ko paņemt līdzi.",
    image: "/media/uznemumiem-radosas-darbnicas/radosas-darbnicas-08.webp",
  },
  {
    slug: "mazulu-zona",
    text: "Mīkstie kluči, piepūšamā pils un ziepju burbuļi pašiem mazākajiem.",
    image: "/media/uznemumiem-mazulu-zona/mazulu-zona-05.webp",
  },
  {
    slug: "sejas-apgleznosana",
    text: "Zīmējumi un glitteru tetovējumi. Lielākam pasākumam — vairāki mākslinieki.",
    image: "/media/tukuma-rozu-svetki-2025/tukuma-rozu-svetki-2025-07.webp",
  },
  {
    ...PLAY,
    icon: "Drama",
  },
  {
    slug: "pasakumu-organizesana",
    text: "Scenārijs, vadītājs un programma visai dienai. Jums — viens kontakts.",
    image: "/media/pasakumu-organizesana/pasakums-22.webp",
  },
];

/** Programmu piemēri — kā piedāvājumus var salikt kopā */
export const SUMMER_PROGRAMS: { title: string; text: string; items: string[] }[] = [
  {
    title: "Ģimenes diena",
    text: "Darbiniekiem kopā ar bērniem.",
    items: ["Radošās darbnīcas", "Sejas apgleznošana", "Mazuļu zona", "Putu ballīte noslēgumā"],
  },
  {
    title: "Komandas diena",
    text: "Kolēģiem, kuri grib kustēties un sacensties.",
    items: ["Sporta spēles un stafetes", "Lielformāta spēles", "Tiesneši un punktu skaitīšana", "Uzvarētāju apbalvošana"],
  },
  {
    title: "Pilsētas svētki",
    text: "Apmeklētājiem dažādos vecumos.",
    items: ["Scenārijs un pasākuma vadītājs", "Rotaļuzvedums bērniem", "Lielformāta spēles", "Radošās darbnīcas"],
  },
];

/** Fotolente lapas apakšā: bilde + paraksts */
export const SUMMER_PHOTOS: { src: string; caption: string }[] = [
  { src: "/media/vizium-jubileja/vizium-jubileja-09.webp", caption: "Burbuļu šovs" },
  { src: "/media/uznemumiem-sporta-speles/sporta-speles-07.webp", caption: "Sporta spēles" },
  { src: "/media/tukuma-rozu-svetki-2025/tukuma-rozu-svetki-2025-08.webp", caption: "Tējnīca" },
  { src: "/media/lielformata-speles/lielformata-speles-09.webp", caption: "Lielformāta spēles" },
  { src: "/media/uznemumiem-putu-ballite/putas-02.webp", caption: "Putu ballīte" },
  { src: "/media/uznemumiem-radosas-darbnicas/radosas-darbnicas-06.webp", caption: "Radošās darbnīcas" },
  { src: "/media/pasakumu-organizesana/pasakums-06.webp", caption: "Pilsētas svētki" },
  { src: "/media/uznemumiem-mazulu-zona/mazulu-zona-10.webp", caption: "Mazuļu zona" },
  { src: "/media/dobeles-pilsetas-svetki-2026/dobeles-pilsetas-svetki-2026-05.webp", caption: "Tējnīca" },
  { src: "/media/lielformata-speles/lielformata-speles-01.webp", caption: "Lielformāta spēles" },
];
