"use client";

import { Scissors } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { partsOf, type Point } from "@/loom/patterns";

/** The real parts of a dress in M, as the cutting table uses them. */
const [front, back, sleeve] = partsOf("DRESS", "M").map(({ points }) => points) as [Point[], Point[], Point[]];
const wide = (points: Point[]) => Math.max(...points.map(([x]) => x)), high = (points: Point[]) => Math.max(...points.map(([, y]) => y)), path = (points: Point[]) => `M${points.map(([x, y]) => `${x} ${y}`).join("L")}Z`, long = (points: Point[]) => points.reduce((all, [x, y], index) => { const [a, b] = points[(index + 1) % points.length]!; return all + Math.hypot(a - x, b - y); }, 0);
const middle = wide(front) / 2, arm = wide(sleeve) / 2;
/** Where a part lies on the cloth, and where it belongs on the dress. Turned around its own middle line. */
type Place = { points: Point[]; from: [number, number, number]; to: [number, number, number]; name: string };
const places: Place[] = [
  { name: "Back", points: back, from: [8, 7, 0], to: [102 - middle, 6, 0] }, { name: "Sleeve", points: sleeve, from: [152, 7, 0], to: [102 + 22 - arm, 11, -33] }, { name: "Sleeve", points: sleeve, from: [152, 60, 0], to: [102 - 22 - arm, 11, 33] }, { name: "Front", points: front, from: [80, 7, 0], to: [102 - middle, 6, 0] },
];
const part = (value: number, from: number, to: number) => { const t = Math.min(1, Math.max(0, (value - from) / (to - from))); return t * t * (3 - 2 * t); };
const captions = ["The parts are laid on the cloth, along the threads.", "The scissors follow the lines.", "The four parts are free. The rest goes into the box for small things.", "Front, back and two sleeves find each other.", "Sewn. The order that waited for it can go out."];
/** Scrolling cuts the cloth and sews a dress out of it. */
export function CutScene() {
  const box = useRef<HTMLDivElement>(null), [at, setAt] = useState(0), [isStill, setStill] = useState(false);
  useEffect(() => {
    const quiet = matchMedia("(prefers-reduced-motion: reduce)"), set = () => { setStill(quiet.matches); if (quiet.matches) setAt(1); }; let frame = 0; const first = requestAnimationFrame(set);
    const move = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => { const element = box.current; if (!element || quiet.matches) return; const { top, height } = element.getBoundingClientRect(); setAt(Math.min(1, Math.max(0, -top / (height - innerHeight)))); }); };
    move(); addEventListener("scroll", move, { passive: true }); addEventListener("resize", move); quiet.addEventListener("change", set); return () => { cancelAnimationFrame(frame); cancelAnimationFrame(first); removeEventListener("scroll", move); removeEventListener("resize", move); quiet.removeEventListener("change", set); };
  }, []);
  const cut = part(at, 0.08, 0.42), lift = part(at, 0.42, 0.55), join = part(at, 0.58, 0.82), sew = part(at, 0.84, 0.97), caption = captions[at < 0.08 ? 0 : at < 0.44 ? 1 : at < 0.58 ? 2 : at < 0.86 ? 3 : 4]!;
  return <div ref={box} className={isStill ? "" : "h-[320vh]"}><div className={isStill ? "py-6" : "sticky top-0 flex h-dvh flex-col justify-center py-6"}>
    <svg viewBox="-2 -2 204 124" role="img" aria-label="A piece of red cloth is cut into the parts of a dress, and the parts are sewn together" className="mx-auto max-h-[72dvh] w-full max-w-6xl overflow-visible">
      <defs><pattern id="crepe" width="1.2" height="1.2" patternUnits="userSpaceOnUse"><rect width="1.2" height="1.2" fill="#c0202f" /><path d="M0 0H.6V.6H0zM.6 .6H1.200V1.200H.6z" fill="#d23240" /></pattern><filter id="lift" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy={0.4 + lift * 1.6 * (1 - join)} stdDeviation={0.3 + lift * 1.4 * (1 - join * 0.7)} floodColor="#000" floodOpacity={0.15 + lift * 0.45} /></filter></defs>
      <g style={{ opacity: 1 - lift, transform: `translateY(${lift * 16}px)` }}><rect x="0" y="0" width="200" height="118" rx=".8" fill="url(#crepe)" /></g>
      {places.map(({ points, from, to, name }, index) => { const [x0, y0, r0] = from, [x1, y1, r1] = to, center = wide(points) / 2, around = (1 - Math.abs(join * 2 - 1)) * 7 * (index % 2 ? 1 : -1), done = part(cut, index * 0.2, index * 0.2 + 0.4), length = long(points), tip = points[Math.min(points.length - 1, Math.floor(done * points.length))]!;
        return <g key={index} transform={`translate(${x0 + (x1 - x0) * join} ${y0 + (y1 - y0) * join + around - lift * 2 * (1 - join)}) rotate(${r0 + (r1 - r0) * join} ${center} 2)`} filter={lift > 0 ? "url(#lift)" : undefined}>
          <path d={path(points)} fill="url(#crepe)" /><path d={path(points)} fill="none" stroke="#fff" strokeWidth=".45" strokeDasharray="1.6 1.2" opacity={0.75 * (1 - done)} /><path d={path(points)} fill="none" stroke="#fff" strokeWidth=".55" strokeDasharray={length} strokeDashoffset={length * (1 - done)} opacity={1 - join * 0.85} strokeLinejoin="round" />
          <text x={center} y={high(points) / 2} textAnchor="middle" fontSize="4.2" fontWeight="650" fill="#fff" opacity={1 - join}>{name}</text>{done > 0 && done < 1 && <g transform={`translate(${tip[0] - 3.5} ${tip[1] - 3.5})`}><circle cx="3.5" cy="3.5" r="4.6" fill="#ffc145" /><Scissors width={5} height={5} x={1} y={1} color="#17181a" /></g>}</g>; })}
      <g fill="none" stroke="#ffc145" strokeWidth=".6" strokeDasharray="1.7 1" strokeLinecap="round" style={{ opacity: sew > 0 ? 1 : 0, clipPath: `inset(0 0 ${(1 - sew) * 100}% 0)` }}><path d={`M${102 - middle + 2.5} 107H${102 + middle - 2.5}`} /><path d="M81 12Q79 22 76.500 30M123 12Q125 22 127.500 30" /><path d="M94.500 7.500Q97 16.500 102 16.500T109.500 7.500" /></g>
    </svg>
    <p className="wrap mt-6 min-h-14 text-center text-lg font-semibold md:text-xl">{caption}</p>
  </div></div>;
}
