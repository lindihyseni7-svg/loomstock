/** Reads CSV with commas, semicolons or tabs, and with quotes around cells that need them. */
export function readCsv(text: string): string[][] {
  const plain = text.replace(/^\ufeff/, ""), first = plain.slice(0, plain.search(/\r?\n|$/)), sign = [";", "\t", ","].map((one) => ({ one, count: first.split(one).length })).sort((a, b) => b.count - a.count)[0]!.one;
  const rows: string[][] = []; let row: string[] = [], cell = "", isQuoted = false;
  for (let index = 0; index < plain.length; index++) {
    const letter = plain[index]!;
    if (isQuoted) { if (letter !== '"') cell += letter; else if (plain[index + 1] === '"') { cell += '"'; index++; } else isQuoted = false; }
    else if (letter === '"' && cell.trim() === "") { cell = ""; isQuoted = true; }
    else if (letter === sign) { row.push(cell.trim()); cell = ""; }
    else if (letter === "\n") { row.push(cell.trim()); rows.push(row); row = []; cell = ""; }
    else if (letter !== "\r") cell += letter;
  }
  if (cell || row.length > 0) { row.push(cell.trim()); rows.push(row); }
  return rows;
}
