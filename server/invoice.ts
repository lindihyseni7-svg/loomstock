export type Invoice = { number: string; date: string; due: string; seller: { name: string; street: string; city: string; iban: string }; buyer: { name: string; street: string; city: string }; lines: { text: string; quantity: number; price: number; amount: number }[]; total: number };

/** Letters that the standard fonts of a PDF know (WinAnsi). Others become a question mark, and brackets are escaped. */
const plain = (text: string) => [...text.replace(/[–—]/g, "-").replace(/[“”]/g, '"').replace(/’/g, "'")].map((one) => { const code = one.codePointAt(0)!; return one === "(" || one === ")" || one === "\\" ? `\\${one}` : code < 127 ? one : code >= 0xa0 && code <= 0xff ? `\\${code.toString(8)}` : one === "€" ? "\\200" : "?"; }).join("");
const euro = (cents: number) => `${Math.trunc(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;
/** One page with real text, without a library: a few lines in Helvetica and two rules. Sums are in cents. */
export function invoicePdf(one: Invoice): Buffer {
  const out: string[] = [], put = (text: string, x: number, y: number, size = 10, isBold = false) => out.push(`BT /${isBold ? "B" : "R"} ${size} Tf ${x} ${y} Td (${plain(text)}) Tj ET`), rule = (y: number) => out.push(`0.8 w 50 ${y} m 545 ${y} l S`);
  // Digits are all equally wide in Helvetica, so sums can stand on the right edge.
  const right = (text: string, x: number, y: number, size = 10, isBold = false) => put(text, x - [...text].reduce((sum, letter) => sum + (letter === "." || letter === " " ? 0.278 : 0.556), 0) * size, y, size, isBold);
  put(one.seller.name, 50, 780, 16, true); put(one.seller.street, 50, 763); put(one.seller.city, 50, 750);
  put("INVOICE", 400, 780, 18, true); put("Invoice number:", 400, 757); put(one.number, 480, 757); put("Invoice date:", 400, 743); put(one.date, 480, 743); put("Due date:", 400, 729); put(one.due, 480, 729);
  put("Bill to", 50, 700, 10, true); put(one.buyer.name, 50, 686); put(one.buyer.street, 50, 673); put(one.buyer.city, 50, 660);
  put("Description", 50, 620, 10, true); put("Quantity", 320, 620, 10, true); put("Unit price", 400, 620, 10, true); put("Amount", 508, 620, 10, true); rule(612);
  let y = 596; for (const line of one.lines) { put(line.text, 50, y); right(String(line.quantity), 358, y); right(euro(line.price), 448, y); right(euro(line.amount), 545, y); y -= 18; }
  rule(y + 6); put("Net amount", 400, y - 12); right(euro(one.total), 545, y - 12); put("VAT 0%", 400, y - 28); right("0.00", 545, y - 28); put("Total EUR", 400, y - 48, 12, true); right(euro(one.total), 545, y - 48, 12, true);
  put(`IBAN: ${one.seller.iban}`, 50, y - 90); put("Example of a made-up shop. This is not a real invoice.", 50, 60, 9);
  const stream = out.join("\n"), font = (name: string) => `<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`;
  const parts = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>", "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /R 5 0 R /B 6 0 R >> >> >>", `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`, font("Helvetica"), font("Helvetica-Bold")];
  let file = "%PDF-1.4\n"; const places = parts.map((part, index) => { const at = file.length; file += `${index + 1} 0 obj\n${part}\nendobj\n`; return at; }), start = file.length;
  file += `xref\n0 ${parts.length + 1}\n0000000000 65535 f \n${places.map((at) => `${String(at).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${parts.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;
  return Buffer.from(file, "latin1");
}
