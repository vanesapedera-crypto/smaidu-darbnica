"use client";

import { useEffect, useRef } from "react";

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
export default function HeroVideo({ id, start, end }: { id: string; start: number; end: number }) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current;
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (!el || saveData || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let stopped = false;
    let timer: ReturnType<typeof setInterval> | undefined;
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

        const time = (i: number) => players[i]?.getCurrentTime?.() ?? 0;
        const show = (i: number | null) => slots.forEach((slot, n) => slot.toggleAttribute("data-on", n === i));
        const launch = (i: number) => {
          players[i].seekTo(from, true);
          players[i].playVideo();
        };

        const tick = () => {
          if (!ready[current]) return;
          const now = time(current);
          if (!shown) {
            if (playing[current] && now >= start) {
              shown = true;
              show(current);
            }
            return;
          }
          const next = 1 - current;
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
          } else if (now >= end) {
            // Otrs vēl nav gatavs (lēns internets) — līdz tam redzama fotogrāfija
            show(null);
            shown = false;
            players[current].pauseVideo();
            if (ready[next]) {
              if (!preparing) launch(next);
              current = next;
            } else launch(current);
            preparing = false;
          }
        };

        slots.forEach((slot, i) => {
          players[i] = new YT.Player(slot.firstElementChild as HTMLElement, {
            videoId: id,
            host: "https://www.youtube-nocookie.com",
            playerVars: { mute: 1, controls: 0, start: from, playsinline: 1, rel: 0, disablekb: 1, fs: 0, iv_load_policy: 3, origin: window.location.origin },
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
                playing[i] = data === PLAYING;
                if (playing[i]) players[i].unloadModule?.("captions");
              },
            },
          });
        });
        timer = setInterval(tick, 100);
      })
      .catch(() => {});

    return () => {
      stopped = true;
      clearInterval(timer);
      players.forEach((p) => p.destroy());
      el.replaceChildren();
    };
  }, [id, start, end]);

  return <div ref={host} aria-hidden className="hero-video" />;
}
