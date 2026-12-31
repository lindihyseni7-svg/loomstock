import { piecesOf, type Garment } from "@/loom/job";
import { inRows, nest } from "@/loom/nest";

/** Searches beside the page, so nothing freezes. First a quick answer, then a better one. */
self.onmessage = ({ data }: MessageEvent<{ key: string; garments: Garment[]; width: number }>) => {
  const pieces = piecesOf(data.garments), rows = inRows(pieces, data.width);
  for (const tries of [12, 160]) self.postMessage({ key: data.key, layout: nest(pieces, data.width, tries), rows, isLast: tries === 160 });
};
