import { cn } from "@/lib/utils";

/** Garākais vārds virsrakstos (burtu skaits) — vienai kartīšu grupai kopīgs, lai visiem virsrakstiem ir vienāds izmērs */
export const longestWord = (titles: string[]) => Math.max(1, ...titles.flatMap((x) => x.split(/\s+/)).map((w) => w.length));

/**
 * Kartītes virsraksts, kas vienmēr ietilpst: burtu izmērs ir `max`, bet, ja garākais vārds
 * (piem. "Rotaļuzvedumi") kartītē neietilptu, tas ir tik mazs, cik vajag. Vārdus nepārnes un nenogriež.
 * `fit` — garākais vārds visā kartīšu grupā (longestWord), lai blakus kartītēs burti ir vienādi.
 */
export default function FitTitle({ children, max = "1.5rem", fit, className }: { children: string; max?: string; fit?: number; className?: string }) {
  const longest = fit ?? longestWord([children]);
  return (
    <div className="w-full [container-type:inline-size]">
      {/* 0.85 — burta vidējais platums fontam Unbounded (attiecībā pret burtu izmēru), ar nelielu rezervi */}
      <h3 className={cn("display", className)} style={{ lineHeight: 1.18, fontSize: `min(${max}, calc(100cqw / ${(longest * 0.85).toFixed(2)}))` }}>
        {children}
      </h3>
    </div>
  );
}
