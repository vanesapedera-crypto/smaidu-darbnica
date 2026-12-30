import { cn } from "@/lib/utils";

/**
 * Kartītes virsraksts, kas vienmēr ietilpst: burtu izmērs ir `max`, bet, ja garākais vārds
 * (piem. "Rotaļuzvedumi") kartītē neietilptu, viss virsraksts kļūst tik mazs, cik vajag. Vārdus nepārnes un nenogriež.
 */
export default function FitTitle({ children, max = "1.5rem", className }: { children: string; max?: string; className?: string }) {
  const longest = Math.max(1, ...children.split(/\s+/).map((w) => w.length));
  return (
    <div className="w-full [container-type:inline-size]">
      {/* 0.82 — platākā burta vidējais platums fontam Unbounded (attiecībā pret burtu izmēru), ar nelielu rezervi */}
      <h3 className={cn("display", className)} style={{ fontSize: `min(${max}, calc(100cqw / ${(longest * 0.82).toFixed(2)}))` }}>
        {children}
      </h3>
    </div>
  );
}
