import { useId } from "react";
import type { Pattern } from "@/loom/patterns";

type Drawing = { shape: string; seams: string; dots?: [number, number][]; dark?: string };
/** Flat drawings like the ones on a technical sheet. The colour comes from the fabric. */
const drawings: Record<Pattern, Drawing> = {
  DRESS: { shape: "M39 10Q50 21 61 10L73 16Q83 25 87 42L74 47L69 36Q69 47 67 55Q71 82 83 112Q50 119 17 112Q29 82 33 55Q31 47 31 36L26 47L13 42Q17 25 27 16Z", seams: "M33 55Q50 60 67 55M69 36L68 27M31 36L32 27M42 62Q40 90 34 113M58 62Q60 90 66 113M50 60V80M39 10Q50 25 61 10" },
  SHIRT: { shape: "M38 14L50 24L62 14L77 21Q86 34 92 68L80 72L72 46V104Q50 109 28 104V46L20 72L8 68Q14 34 23 21Z", seams: "M50 24V106M72 46L70 30M28 46L30 30M38 14L32 24L44 34L50 24L56 34L68 24L62 14M9 63L21 67M91 63L79 67M58 48H67V59H58Z", dots: [[53, 42], [53, 56], [53, 70], [53, 84], [53, 97]] },
  BLOUSE: { shape: "M34 18Q50 31 66 18L79 25Q91 40 94 62Q88 70 79 66L71 48Q70 74 74 97Q50 103 26 97Q30 74 29 48L21 66Q12 70 6 62Q9 40 21 25Z", seams: "M34 18Q50 36 66 18M71 48L70 32M29 48L30 32M80 60Q88 63 93 57M20 60Q12 63 7 57M42 34Q41 64 38 99M58 34Q59 64 62 99M50 33V52" },
  SKIRT: { shape: "M32 14H68L70 25Q78 66 88 106Q50 114 12 106Q22 66 30 25Z", seams: "M30 25H70M42 26Q38 70 34 110M58 26Q62 70 66 110M50 26V60", dots: [[50, 20]] },
  TROUSERS: { shape: "M31 8H69L72 26L79 113H57L51 44H49L43 113H21L28 26Z", seams: "M30 17H70M50 17V44M50 32Q58 32 59 17M33 18L30 32M67 18L70 32M35 46L31 113M65 46L69 113", dots: [[50, 13]] },
  JACKET: { shape: "M37 12L50 20L63 12L79 20Q88 36 93 76L80 80L73 48V94Q50 98 27 94V48L20 80L7 76Q12 36 21 20Z", seams: "M50 44V96M73 48L71 30M27 48L29 30M37 12L30 30L50 46L70 30L63 12L50 20ZM8 70L21 74M92 70L79 74M33 70H45M55 70H67M27 87Q50 91 73 87", dots: [[46, 54], [46, 66], [46, 78]] },
  CUSHION: { shape: "M14 16Q50 25 86 16Q78 60 86 104Q50 95 14 104Q22 60 14 16Z", seams: "M19 21Q50 30 81 21Q74 60 81 99Q50 90 19 99Q26 60 19 21ZM30 62Q50 58 70 62M40 48Q44 60 38 74M62 46Q58 60 63 75" },
};
export function Garment({ pattern, hex, className, title }: { pattern: Pattern; hex: string | null; className?: string; title?: string }) {
  const id = useId(), { shape, seams, dots } = drawings[pattern], color = hex || "#d8c3cd", line = `color-mix(in oklab, ${color} 62%, #2b0f22)`;
  return <svg viewBox="0 0 100 122" className={className} {...(title ? { role: "img", "aria-label": title } : { "aria-hidden": true })}>
    <defs><pattern id={id} width="3" height="3" patternUnits="userSpaceOnUse"><path d="M0 0H1.500V1.500H0zM1.500 1.500H3V3H1.500z" fill="#fff" opacity=".1" /></pattern></defs>
    <path d={shape} fill={color} stroke={line} strokeWidth="1.6" strokeLinejoin="round" /><path d={shape} fill={`url(#${id})`} /><path d={seams} fill="none" stroke={line} strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />{dots?.map(([x, y]) => <circle key={y} cx={x} cy={y} r="1.7" fill="#fff" stroke={line} strokeWidth=".8" />)}
  </svg>;
}
/** A small piece of cloth with a zigzag edge. */
export const Swatch = ({ hex, className = "size-6" }: { hex: string; className?: string }) => <span aria-hidden className={`inline-block shrink-0 ${className}`} style={{ filter: "drop-shadow(0 0 .6px #2b0f22) drop-shadow(0 0 .6px #2b0f22)" }}><span className="pinked-all twill block size-full" style={{ backgroundColor: hex }} /></span>;
