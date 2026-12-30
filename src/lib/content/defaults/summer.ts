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
    title: "Rotaļuzvedums",
    icon: "Drama",
    text: "Uzvedums bērniem, ko veidojam pēc jūsu pasākuma tematikas.",
    image: "/media/smaidu-darbnica/smaidu-darbnica-01.webp",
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
    title: "Klientu diena vai pilsētas svētki",
    text: "Apmeklētājiem dažādos vecumos.",
    items: ["Scenārijs un pasākuma vadītājs", "Rotaļuzvedums bērniem", "Lielformāta spēles", "Radošās darbnīcas"],
  },
];

/** Praktiski jautājumi par vasaras pasākumiem */
export const SUMMER_FAQ: { question: string; answer: string }[] = [
  {
    question: "Kas jānodrošina mums?",
    answer: "Radošajām darbnīcām vajadzīgi galdi — tos nodrošina pasūtītājs. Materiālus, galdu noformējumu, spēles un inventāru atvedam mēs.",
  },
  {
    question: "Ko darīt, ja sola lietu?",
    answer: "Nojumi varat nodrošināt paši, vai arī par papildu maksu atvedam savas teltis. Par to vienojamies jau plānojot.",
  },
  {
    question: "Cik laicīgi jāpiesaka vasaras pasākums?",
    answer: "Ieteicams vismaz 3–6 nedēļas iepriekš, bet jūnija datumiem — agrāk.",
  },
  {
    question: "Vai braucat pie mums?",
    answer: "Jā, izbraucam visā Latvijā. Ceļa izdevumus aprēķinām pēc pasākuma adreses.",
  },
  {
    question: "Cik tas maksā?",
    answer: "Cena atkarīga no dalībnieku skaita, ilguma un norises vietas. Sagatavosim individuālu piedāvājumu vienas darba dienas laikā.",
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
