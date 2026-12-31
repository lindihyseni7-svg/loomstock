import type { Piece, Placed } from "@/loom/nest";
import { sizeOf, turned } from "@/loom/nest";

/** The layout on the fabric. It lies on its side, as on the cutting table: the length runs to the right. */
export const shades = ["#d6195e", "#00a693", "#e0920a", "#7b4bb8", "#ef7fa9", "#3b78d6", "#b5562a", "#6f9e1f"];
export const pathOf = (piece: Piece, one: Placed) => (one.isTurned ? turned(piece.points) : piece.points).map(([x, y], index) => `${index ? "L" : "M"}${(one.y + y).toFixed(1)} ${(one.x + x).toFixed(1)}`).join("") + "Z";
export function Marker({ pieces, placed, width, length, labels, className }: { pieces: Piece[]; placed: Placed[]; width: number; length: number; labels: string[]; className?: string }) {
  const meters = Array.from({ length: Math.floor(length / 100) }, (_, index) => (index + 1) * 100);
  return <svg viewBox={`-2 -2 ${length + 4} ${width + 18}`} className={className} role="img" aria-label={`${placed.length} parts on ${(length / 100).toFixed(2)} metres of fabric, ${width} cm wide`}>
    <rect width={length} height={width} fill="#fff6e2" stroke="#2b0f22" strokeWidth="1" />
    {meters.map((at) => <g key={at}><line x1={at} x2={at} y1="0" y2={width} stroke="#2b0f22" strokeWidth=".6" strokeDasharray="4 4" opacity=".5" /><text x={at} y={width + 13} textAnchor="middle" fontSize="11" fill="#74526a">{at / 100} m</text></g>)}
    {placed.map((one) => { const piece = pieces[one.piece]; if (!piece) return null; const size = sizeOf(piece.points), at = Math.max(0, labels.indexOf(piece.label)), fill = shades[at % shades.length]!; return <g key={piece.id}><path d={pathOf(piece, one)} fill={fill} fillOpacity=".88" stroke="#2b0f22" strokeWidth=".8" strokeLinejoin="round" /><title>{piece.label}: {piece.id.replace(/^\d+-|-\d+$/g, "")}</title>{size.width > 13 && size.height > 26 && <text x={one.y + size.height / 2} y={one.x + size.width / 2 + 3} textAnchor="middle" fontSize="9.5" fontWeight="700" fill={[1, 2, 4, 7].includes(at % shades.length) ? "#2b0f22" : "#fff"}>{piece.label.split(" ").at(-1)}</text>}</g>; })}
  </svg>;
}
/** The same drawing in real centimetres, for a plotter. */
export function svgFile(pieces: Piece[], placed: Placed[], width: number, length: number) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${length}cm" height="${width}cm" viewBox="0 0 ${length} ${width}"><rect width="${length}" height="${width}" fill="none" stroke="#000" stroke-width=".1"/>${placed.map((one) => { const piece = pieces[one.piece]!, size = sizeOf(piece.points); return `<path d="${pathOf(piece, one)}" fill="none" stroke="#000" stroke-width=".1"/><text x="${one.y + size.height / 2}" y="${one.x + size.width / 2}" font-size="3" text-anchor="middle" font-family="sans-serif">${`${piece.label} ${piece.id.replace(/^\d+-|-\d+$/g, "")}`.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</text>`; }).join("")}</svg>`;
}
