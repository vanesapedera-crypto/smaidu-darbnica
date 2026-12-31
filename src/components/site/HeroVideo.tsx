"use client";

import { useEffect, useRef } from "react";
import { preconnect, preload } from "react-dom";

type Player = {
  mute(): void;
  playVideo(): void;
  pauseVideo(): void;
  /** Izslēdz subtitrus (nav aprakstīts oficiāli, tāpēc var nebūt) */
  unloadModule?(name: string): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getIframe(): HTMLIFrameElement;
  destroy(): void;
};
type YouTubeApi = { Player: new (el: HTMLElement, options: object) => Player };
type YouTubeWindow = Window & { YT?: Partial<YouTubeApi>; onYouTubeIframeAPIReady?: () => void };

const PLAYING = 1;

/** YouTube atskaņotāja skripts — ielādē vienreiz */
let api: Promise<YouTubeApi> | undefined;
const loadApi = () =>
  (api ??= new Promise<YouTubeApi>((resolve, reject) => {
    const w = window as YouTubeWindow;
    if (w.YT?.Player) return resolve(w.YT as YouTubeApi);
    const before = w.onYouTubeIframeAPIReady;
    w.onYouTubeIframeAPIReady = () => {
      before?.();
      resolve(w.YT as YouTubeApi);
    };
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.async = true;
    script.onerror = () => {
      api = undefined;
      reject(new Error("YouTube nav pieejams"));
    };
    document.head.append(script);
  }));

/** Cik sekundes pirms posma sākuma atskaņotājs sāk neredzami — pa to laiku pazūd YouTube virsraksts un ikonas */
const PREROLL = 4;
/** Pirmajā reizē — īsāk, lai video parādās ātrāk */
const FIRST_PREROLL = 2;
/** Pāreja starp atskaņotājiem (tikpat ilga kā globals.css .hero-video-slot) */
const FADE = 0.6;

/**
 * Galvenes fona video: atkārto tikai izvēlēto YouTube video posmu (start–end sekundēs), bez skaņas.
 *
 * YouTube pēc katras pārtīšanas dažas sekundes rāda savu virsrakstu. Tāpēc ir divi atskaņotāji: kamēr viens rāda posmu,
 * otrs neredzami sāk dažas sekundes agrāk un nomaina pirmo tieši posma beigās.
 * Kamēr video nav gatavs (vai YouTube nav pieejams), redzama galvenes fotogrāfija zem tā.
 * Neielādē, ja apmeklētājs ierīcē izvēlējies mazāk kustību vai datu taupīšanu.
 */
function YouTubeLoop({ id, start, end }: { id: string; start: number; end: number }) {
  const host = useRef<HTMLDivElement>(null);
  // Pārlūks sāk ielādēt atskaņotāju uzreiz, negaidot lapas skriptus
  preconnect("https://www.youtube-nocookie.com");
  preload("https://www.youtube.com/iframe_api", { as: "script" });

  useEffect(() => {
    const el = host.current;
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (!el || saveData || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let stopped = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    let retry: (() => void) | undefined;
    const players: Player[] = [];
    const from = Math.max(0, start - PREROLL);

    loadApi()
      .then((YT) => {
        if (stopped) return;
        const slots = [0, 1].map(() => {
          const slot = document.createElement("div");
          slot.className = "hero-video-slot";
          slot.append(document.createElement("div"));
          el.append(slot);
          return slot;
        });
        const ready = [false, false];
        const playing = [false, false];
        let current = 0; // kurš rāda (vai rādīs) posmu
        let shown = false; // vai tas jau ir redzams
        let preparing = false; // vai otrs jau sācis neredzami
        let launchedAt = 0;
        const playingSince = [0, 0];

        const time = (i: number) => players[i]?.getCurrentTime?.() ?? 0;
        const show = (i: number) => slots.forEach((slot, n) => slot.toggleAttribute("data-on", n === i));
        const launch = (i: number) => {
          launchedAt = Date.now();
          players[i].seekTo(from, true);
          players[i].playVideo();
        };

        const tick = () => {
          if (!ready[current]) return;
          const now = time(current);
          if (!shown) {
            // Parāda tikai, kad video tiešām iet jau 2 sekundes — citādi telefonā sākumā redzams melns laukums
            if (playing[current] && now >= start && Date.now() - playingSince[current] > 2000) {
              shown = true;
              show(current);
            } else if (!playing[current] && Date.now() - launchedAt > 4000) {
              launch(current); // neizdevās sākt — mēģina vēlreiz
            }
            return;
          }
          const next = 1 - current;
          // Otru atskaņotāju ielādē tikai īsi pirms posma beigām — lai lapa (īpaši telefonā) ielādējas ātrāk
          if (!players[next] && now >= end - 20) create(next);
          if (!preparing && ready[next] && now >= end - FADE - (start - from)) {
            preparing = true;
            launch(next);
          }
          if (now < end - FADE) return;
          if (preparing && playing[next] && time(next) >= start - 0.3 && time(next) < end - 1) {
            const old = current;
            current = next;
            preparing = false;
            show(current);
            setTimeout(() => !stopped && old !== current && players[old].pauseVideo(), FADE * 1000 + 100);
          } else if (ready[next] && Date.now() - launchedAt > 8000) {
            // Otrs vēl nav gatavs (lēns internets): pašreizējais turpina rādīt video tālāk, nevis pārslēdzas uz bildi
            preparing = true;
            launch(next);
          }
        };

        function create(i: number) {
          players[i] = new YT.Player(slots[i].firstElementChild as HTMLElement, {
            videoId: id,
            host: "https://www.youtube-nocookie.com",
            playerVars: { autoplay: i === 0 ? 1 : 0, mute: 1, controls: 0, start: i === 0 ? Math.max(0, start - FIRST_PREROLL) : from, playsinline: 1, rel: 0, disablekb: 1, fs: 0, iv_load_policy: 3, origin: window.location.origin },
            events: {
              onReady: () => {
                ready[i] = true;
                const frame = players[i].getIframe();
                frame.tabIndex = -1;
                frame.title = "";
                players[i].mute();
                if (i === 0) launch(0);
              },
              onStateChange: ({ data }: { data: number }) => {
                if (data === PLAYING && !playing[i]) playingSince[i] = Date.now();
                playing[i] = data === PLAYING;
                if (playing[i]) players[i].unloadModule?.("captions");
              },
            },
          });
        }
        create(0);
        // Ja pārlūks neļauj video sākties pašam (piem. enerģijas taupīšana), mēģina vēlreiz pēc pirmā pieskāriena vai klikšķa
        retry = () => {
          if (ready[current] && !playing[current]) launch(current);
        };
        window.addEventListener("pointerdown", retry);
        timer = setInterval(tick, 100);
      })
      .catch(() => {});

    return () => {
      stopped = true;
      clearInterval(timer);
      if (retry) window.removeEventListener("pointerdown", retry);
      players.forEach((p) => p?.destroy());
      el.replaceChildren();
    };
  }, [id, start, end]);

  return <div ref={host} aria-hidden className="hero-video" />;
}

/**
 * Galvenes fona video. Ja ir savs fails (`file`), rāda to — tas strādā visās ierīcēs, arī telefonā, un atkārtojas bez pārrāvuma.
 * Bez faila — YouTube posms.
 */
export default function HeroVideo({ file, poster, ...youtube }: { file?: string; poster?: string; id: string; start: number; end: number }) {
  return file ? <FileLoop file={file} poster={poster} /> : <YouTubeLoop {...youtube} />;
}

function FileLoop({ file, poster }: { file: string; poster?: string }) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      video.pause();
      return;
    }
    // Ja pārlūks neļauj sākt pašam (piem. enerģijas taupīšana telefonā), sāk pēc pirmā pieskāriena
    video.muted = true;
    const play = () => void video.play().catch(() => {});
    play();
    window.addEventListener("touchstart", play, { once: true, passive: true });
    return () => window.removeEventListener("touchstart", play);
  }, [file]);

  return (
    <div aria-hidden className="hero-video">
      <video ref={ref} src={file} poster={poster} autoPlay muted loop playsInline preload="auto" disablePictureInPicture tabIndex={-1} className="size-full object-cover" />
    </div>
  );
}
