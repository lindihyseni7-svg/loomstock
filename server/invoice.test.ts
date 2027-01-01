import { expect, test } from "vitest";
import { invoicePdf } from "./invoice";

const invoice = (name: string) => invoicePdf({ number: "LS-1", date: "2027-01-01", due: "2027-01-15", seller: { name: "Example Atelier", street: "Street 1", city: "Prishtina", iban: "XK051212012345678906" }, buyer: { name, street: "Street 2", city: "Prizren" }, lines: [{ text: "Luna dress (red)", quantity: 2, price: 4500, amount: 9000 }], total: 9005 }).toString("latin1");
test("the invoice is a PDF whose table points to the right places", () => {
  const file = invoice("Ana"), start = Number(/startxref\n(\d+)/.exec(file)![1]); expect(file.slice(start, start + 4)).toBe("xref");
  const places = [...file.slice(start).matchAll(/^(\d{10}) 00000 n/gm)].map(([, at]) => Number(at)); expect(places).toHaveLength(6); places.forEach((at, index) => expect(file.slice(at, at + 7)).toBe(`${index + 1} 0 obj`));
  const length = Number(/Length (\d+)/.exec(file)![1]), from = file.indexOf("stream\n") + 7; expect(file.slice(from + length, from + length + 10)).toBe("\nendstream"); expect(file).toContain("(90.05)");
});
test("names can’t break out of the text", () => { expect(invoice("Arbër) Tj (x\\")).toContain("(Arb\\353r\\) Tj \\(x\\\\)"); expect(invoice("Żaneta 李")).toContain("(?aneta ?)"); });
