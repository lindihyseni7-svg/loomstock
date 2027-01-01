import { cities, colors, common, joins, letterSizes, nots, numbers, pieceWords, plain, sizeMarks, sizeWords, type Language } from "./words";

export type Item = { product: string | null; color: string | null; size: string | null; quantity: number; /** The words fit to several products, so somebody has to choose. */ others?: string[] };
export type Mark = { from: number; to: number; kind: "PRODUCT" | "COLOR" | "SIZE" | "QUANTITY" | "PHONE" | "CITY" | "STREET" | "NAME" | "BODY"; value: string; /** Which item of the order this word belongs to. */ item?: number };
export type Reading = { language: Language; wants: "ORDER" | "QUESTION" | "OTHER"; items: Item[]; name: string | null; phone: string | null; city: string | null; street: string | null; body: Body; marks: Mark[] };
/** Measures of a person, in centimetres. */
export type Body = { chest?: number; waist?: number; hip?: number; height?: number };
/** What the shop sells, with the words that customers use for it. */
export type Known = { id: string; name: string; words: string[]; sizes: string[]; colors: string[] };

type Token = { text: string; plain: string; from: number; to: number; /** Something like a comma or a new line stands before it. */ isNew: boolean };
const tokens = (message: string): Token[] => { const list: Token[] = []; let last = 0; message = message.replace(/(?<![\p{L}\p{N}])([tT])[’'](?=\p{L}{3})/gu, "$1 "); for (const match of message.matchAll(/[\p{L}\p{M}\p{N}]+(?:[’'][\p{L}\p{M}]+)?|[+&]/gu)) { const from = match.index; list.push({ text: match[0], plain: plain(match[0]), from, to: from + match[0].length, isNew: list.length === 0 || /[,;.!?\n:()]/.test(message.slice(last, from)) }); last = from + match[0].length; } return list; };

/** How many letters have to be changed, stopping early when it is too many. Two letters in the wrong order count once. */
export function distance(a: string, b: string, most: number) {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let before: number[] = [], last = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const row = [i]; let least = i;
    for (let j = 1; j <= b.length; j++) { let cost = Math.min(last[j]! + 1, row[j - 1]! + 1, last[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cost = Math.min(cost, before[j - 2]! + 1); row.push(cost); least = Math.min(least, cost); }
    if (least > most) return most + 1;
    before = last; last = row;
  }
  return last[b.length]!;
}
const endings = /^(i|in|it|e|en|et|a|at|n|un|u|s|es|er|ave|eve|ja|jen|ne|nat|nin|ve|te|r)$/;
/** 1 for the word itself, less for an ending or a typing mistake, 0 for another word. */
export function alike(word: string, wanted: string) {
  if (word === wanted) return 1;
  if (wanted.length >= 4 && word.startsWith(wanted) && endings.test(word.slice(wanted.length))) return 0.95;
  // fustan – fustani, këmishë – këmisha: the last letter changes too.
  if (wanted.length >= 5 && word.length >= 5 && word.length <= wanted.length + 3) { const stem = wanted.slice(0, -1); if (word.startsWith(stem) && (word.length === stem.length || endings.test(word.slice(stem.length)))) return 0.93; }
  // Nora – Norën, Norës.
  if (wanted.length === 4 && wanted.endsWith("a") && word.startsWith(wanted.slice(0, -1)) && /^(en|es)$/.test(word.slice(3))) return 0.92;
  const most = wanted.length >= 8 ? 2 : wanted.length >= 5 ? 1 : 0;
  if (most === 0) return 0;
  const count = distance(word, wanted, most); return count <= most ? 0.9 - count * 0.08 : 0;
}

type Seen = { kind: "PRODUCT" | "COLOR" | "SIZE" | "QUANTITY"; value: string; at: number; end: number; /** Other products that the same words could mean. */ others?: string[]; /** The same product, named a second time in other words. */ again?: Seen };
function findProducts(list: Token[], known: Known[], used: Set<number>): Seen[] {
  // A word that many products share says little. "Fustani Luna" is found by Luna, "fustani" alone by being the only dress.
  const parts = known.map((one) => ({ one, name: tokens(one.name).map((token) => token.plain).filter((word) => word.length > 2), words: one.words.map(plain) }));
  const owners = new Map<string, number>(); for (const { name, words } of parts) for (const word of new Set([...name, ...words])) owners.set(word, (owners.get(word) ?? 0) + 1);
  const found: Seen[] = [];
  for (let at = 0; at < list.length; at++) {
    if (used.has(at)) continue;
    let best: { ids: string[]; score: number; end: number } | null = null;
    for (const { one, name, words } of parts) {
      let score = 0, end = at, misses = 0;
      for (let next = at; next < Math.min(list.length, at + 4); next++) {
        if (next > at && (list[next]!.isNew || joins.has(list[next]!.plain))) break;
        let value = 0; if (!used.has(next)) for (const word of [...name, ...words]) { const like = alike(list[next]!.plain, word); if (like > 0) value = Math.max(value, like * (1 + 3 / owners.get(word)!)); }
        if (value > 0) { score += value; end = next; } else if (next === at || ++misses > 1) break;
      }
      if (score === 0) continue;
      if (!best || score > best.score + 0.01) best = { ids: [one.id], score, end }; else if (Math.abs(score - best.score) <= 0.01) best.ids.push(one.id);
    }
    if (!best) continue;
    found.push({ kind: "PRODUCT", value: best.ids[0]!, at, end: best.end, ...(best.ids.length > 1 && { others: best.ids }) });
    for (let next = at; next <= best.end; next++) if (next === at || parts.some(({ name, words }) => [...name, ...words].some((word) => alike(list[next]!.plain, word) > 0))) used.add(next);
    at = best.end;
  }
  // "Fustanin e zi Luna": both words are about one thing.
  return found.reduce<Seen[]>((all, one) => {
    const last = all.at(-1), isApart = last && list.slice(last.end + 1, one.at + 1).some((token) => token.isNew || joins.has(token.plain)), both = last && (last.others ?? [last.value]).filter((id) => (one.others ?? [one.value]).includes(id));
    if (!last || isApart || !both || both.length === 0 || (!last.others && !one.others)) return [...all, one];
    return [...all.slice(0, -1), { ...last, value: both[0]!, others: both.length > 1 ? both : undefined, again: one }];
  }, []);
}

const phonePattern = /(?:\+|00)?\d[\d\s/().-]{6,17}\d/g, streetPattern = /(?:^|[\s,;:])((?:rruga|rr\.?|lagjja|lagja|bulevardi|blv\.?|fshati|street|ulica)\s+[^,;\n]{2,60}|[\p{L}.-]+(?:stra(?:ß|ss)e|str\.|gasse|weg|platz|allee)[ \t]*\d+(?:[ \t]?[a-z]\b)?|\d{1,4}\s+[\p{L}]+\s+(?:street|road|avenue|lane))/giu;
const bodyWords: [keyof Body, RegExp][] = [["chest", /\b(?:gjoks\w*|bust\w*|chest|brust\w*|kraharor\w*)\b\D{0,12}(\d{2,3})\b/], ["waist", /\b(?:bel\w*|mes[ie]n?|waist|taille)\b\D{0,12}(\d{2,3})\b/], ["hip", /\b(?:vithe\w*|ije\w*|kofsh\w*|hips?|hufte\w*)\b\D{0,12}(\d{2,3})\b/], ["height", /\b(?:gjates\w*|gjat[ei]|shtat\w*|height|tall|grosse von|korpergrosse)\b\D{0,12}(1\d\d)\b/]];

/** Reads one message. No model and no guessing: every word that was understood gets a mark, and what is missing stays empty. */
export function read(message: string, known: Known[]): Reading {
  const list = tokens(message), used = new Set<number>(), marks: Mark[] = [], cover = (from: number, to: number) => list.forEach((token, index) => { if (token.from < to && token.to > from) used.add(index); });
  // Plain text of the same length would be handy, but accents and ß change it, so places are taken from the tokens.
  const mark = (kind: Mark["kind"], from: number, to: number, value: string, item?: number) => marks.push({ kind, from, to, value, ...(item !== undefined && { item }) });

  let phone: string | null = null;
  for (const match of message.matchAll(phonePattern)) { const digits = match[0].replace(/[^\d+]/g, "").replace(/^00/, "+"); if (digits.length < 8 || digits.length > 15 || !/^[+0]/.test(digits)) continue; phone = digits.startsWith("0") && /^04[3-9]\d{6}$/.test(digits) ? `+383${digits.slice(1)}` : digits; mark("PHONE", match.index, match.index + match[0].length, phone); cover(match.index, match.index + match[0].length); break; }

  const body: Body = {}, even = list.map((token) => token.plain); let text = ""; const places: number[] = [];
  list.forEach((token, index) => { places.push(text.length); text += (index > 0 && token.isNew ? " , " : " "); places[index] = text.length; text += even[index]!; });
  // "92 gjoks 74 bel": the numbers stand before the words. Then the next number belongs to the next word.
  const turned = / (\d{2,3}) (?:cm )?(gjoks\w*|bust\w*|chest|brust\w*|bel\w*|waist|taille)(?= |$)/.exec(text), isTurned = turned !== null && !/(gjoks\w*|bust\w*|chest|brust\w*|bel\w*|waist|taille|vithe\w*|hips?)\D{0,12} $/.test(text.slice(0, turned.index + 1));
  if (isTurned) { for (const [part, pattern] of bodyWords) { const word = /\\b(\(\?:.+?\))\\b/.exec(pattern.source)![1]!, match = new RegExp(` (\\d{2,3}) (?:cm )?${word}(?= |$)`).exec(text), value = Number(match?.[1]); if (!match || value < 50 || value > 205) continue; body[part] = value; const at = places.indexOf(match.index + 1); if (at >= 0) { mark("BODY", list[at]!.from, list[at]!.to, `${part} ${value} cm`); used.add(at); used.add(at + 1); } } }
  else for (const [part, pattern] of bodyWords) { const match = pattern.exec(text), value = Number(match?.[1]); if (!match || (part === "height" ? value < 140 || value > 205 : value < 50 || value > 160)) continue; body[part] = value; const at = places.findIndex((place) => place === match.index + match[0].length - match[1]!.length); if (at >= 0) { used.add(at); mark("BODY", list[at]!.from, list[at]!.to, `${part} ${value} cm`); } for (let index = 0; index < list.length; index++) if (places[index]! >= match.index && places[index]! < match.index + match[0].length) used.add(index); }

  let street: string | null = null; const road = [...message.matchAll(streetPattern)][0];
  if (road) { let value = road[1]!; const stop = /\s+(?:tel|telefoni|nr\.? ?tel|numri i tel|emri|ne |në |in )/i.exec(value); if (stop) value = value.slice(0, stop.index); value = value.trim().replace(/[.\s]+$/, ""); const from = message.indexOf(value, road.index); street = value; mark("STREET", from, from + value.length, value); cover(from, from + value.length); }

  let city: string | null = null;
  for (let at = 0; at < list.length && !city; at++) { if (used.has(at)) continue; for (const [name, ...words] of cities) { const two = `${even[at]} ${even[at + 1] ?? ""}`, isTwo = words.includes(two), isOne = words.some((word) => word === even[at] || (word.length >= 6 && distance(even[at]!, word, 1) <= 1)); if (!isTwo && !isOne) continue; city = name; const end = isTwo ? at + 1 : at; mark("CITY", list[at]!.from, list[end]!.to, name); used.add(at); used.add(end); break; } }

  let name: string | null = null; const title = /(?:emri(?: im)?(?: eshte| osht| është)?|quhem|me emrin|në emër të|ne emer te|[Mm]y name is|[Nn]ame(?: is|:)?|mein name ist|ich bin|jam)\s*:?\s*(\p{Lu}[\p{L}’'-]+(?:\s+\p{Lu}[\p{L}’'-]+){0,2})/u.exec(message) ?? /(?:Emri|Name|Mbiemri|Emri dhe mbiemri|Emri mbiemri)\s*:?\s*(\p{Lu}[\p{L}’'-]+(?:\s+\p{Lu}[\p{L}’'-]+){0,2})/u.exec(message);
  // Or a line, or a piece between two commas, that is nothing but two names.
  const alone = title ? null : [...message.matchAll(/(?<=^|[\n,;.])[ \t]*(\p{Lu}\p{Ll}+(?: \p{Lu}\p{Ll}+){1,2})[ \t]*(?=$|[\n,;.])/gu)].find((match) => { const from = match.index + match[0].indexOf(match[1]!), inside = list.filter((token) => token.from >= from && token.to <= from + match[1]!.length); return inside.length >= 2 && inside.every((token) => !used.has(list.indexOf(token)) && !Object.values(common).some((words) => words.has(token.plain)) && !colors.some(({ words }) => words.includes(token.plain)) && !known.some((one) => [...tokens(one.name).map((part) => part.plain), ...one.words.map(plain)].some((word) => alike(token.plain, word) > 0))); });
  const person = title ?? alone;
  if (person) { name = person[1]!; const from = person.index + person[0].lastIndexOf(name); mark("NAME", from, from + name.length, name); cover(from, from + name.length); }

  const seen: Seen[] = [], sizes = new Set(known.flatMap((one) => one.sizes));
  for (let at = 0; at < list.length; at++) {
    if (used.has(at)) continue;
    const word = even[at]!, before = even[at - 1], next = even[at + 1], isMarked = before !== undefined && (sizeMarks.has(before) || (sizeMarks.has(even[at - 2] ?? "") && !list[at]!.isNew));
    const color = colors.find(({ words }) => words.includes(word)); 
    if (color && !(word === "sand" && known.some((one) => one.name.toLowerCase().includes("sand")))) { used.add(at); if (!(before && nots.has(before)) && !(nots.has(even[at - 2] ?? "") && ["e", "i", "te", "the", "das", "die"].includes(before ?? ""))) { // "blu e errët", "dark blue", "helles Blau"
      const near = [even[at - 1], even[at - 2], next, even[at + 2]].filter(Boolean) as string[], isBlue = color.id === "blue" || color.id === "sky", isDark = near.some((one) => /^(erret|errt|erreta|dark|dunkles?)$/.test(one)), isLight = near.some((one) => /^(celet|celt|celta|light|helles?)$/.test(one));
      seen.push({ kind: "COLOR", value: isBlue && isDark ? "navy" : isBlue && isLight ? "sky" : color.id, at, end: at }); } continue; }
    const letters = sizeWords[word] ?? (letterSizes.includes(word.toUpperCase()) ? word.toUpperCase() : null), isUpper = list[at]!.text === list[at]!.text.toUpperCase();
    if (letters && (isMarked || isUpper || word.length > 1 || (word !== "s" && ["ne", "në", "in", "size", "dhe", "and", "und"].includes(before ?? "")) || (word !== "s" && (at === list.length - 1 || list[at + 1]!.isNew))) && !/^\d+$/.test(before === undefined || !/^m$/.test(word) || isUpper ? "" : before)) { used.add(at); if (before && sizeMarks.has(before)) used.add(at - 1); seen.push({ kind: "SIZE", value: letters, at, end: at }); continue; }
    // "40 fustana" are forty dresses, "Teo 40" is a size.
    if (/^\d{2}$/.test(word) && !isMarked && next && !list[at + 1]!.isNew && known.some((one) => one.words.some((name) => alike(next, plain(name)) > 0))) { used.add(at); seen.push({ kind: "QUANTITY", value: String(Number(word)), at, end: at }); continue; }
    if (/^\d{2}$/.test(word) && (sizes.has(word) || isMarked) && !(next && pieceWords.has(next) && !sizes.has(word))) { used.add(at); if (before && sizeMarks.has(before)) used.add(at - 1); seen.push({ kind: "SIZE", value: word, at, end: at }); continue; }
    const times = /^(?:x(\d{1,2})|(\d{1,2})x)$/.exec(word), count = times ? Number(times[1] ?? times[2]) : /^\d{1,2}$/.test(word) ? Number(word) : numbers[word];
    if (count && count < 100 && (times || (next && pieceWords.has(next)) || (before === "x") || (next !== undefined && !/^(euro|eur|dite|days|tage|muaj|ore|vjec|cm|kg)$/.test(next) && list[at + 1]!.text !== "m" && (count > 1 || /^\d$/.test(word) || letterSizes.includes(next.toUpperCase()) || colors.some(({ words }) => words.includes(next))) && !list[at + 1]!.isNew))) { used.add(at); const isPiece = Boolean(next && pieceWords.has(next)); if (isPiece) used.add(at + 1); seen.push({ kind: "QUANTITY", value: String(count), at, end: isPiece ? at + 1 : at }); }
  }
  const things = findProducts(list, known, used), all = [...seen, ...things].sort((a, b) => a.at - b.at);

  // Which word belongs to which product: words between a comma and a product belong to it, the others to the product before them.
  const groups = things.map((thing) => ({ thing, parts: [] as Seen[] })), loose: Seen[] = [];
  for (const [index, one] of all.entries()) {
    if (one.kind === "PRODUCT") continue;
    const later = all.slice(index + 1).find(({ kind }) => kind === "PRODUCT"), earlier = all.slice(0, index).findLast(({ kind }) => kind === "PRODUCT");
    const isApart = (from: number, to: number) => { for (let at = from + 1; at <= to; at++) if (list[at]!.isNew || joins.has(even[at]!)) return true; return false; };
    // "2 fustana dhe 3 bluza": a number stands before its product, also without a comma.
    const isBefore = later && !isApart(one.end, later.at) && (!earlier || isApart(earlier.end, one.at) || (one.kind === "QUANTITY" && later.at === one.end + 1));
    const owner = isBefore ? later : (earlier ?? later), group = groups.find(({ thing }) => thing === owner);
    if (group) group.parts.push(one); else loose.push(one);
  }
  if (groups.length === 0 && loose.length > 0) groups.push({ thing: { kind: "PRODUCT", value: "", at: -1, end: -1 }, parts: loose });
  const items: Item[] = [];
  for (const { thing, parts } of groups) {
    const start = items.length, fresh = () => ({ product: thing.value || null, color: null as string | null, size: null as string | null, quantity: 0, ...(thing.others && { others: thing.others }) }); let item = fresh(); items.push(item);
    if (thing.at >= 0) mark("PRODUCT", list[thing.at]!.from, list[thing.end]!.to, thing.value, start);
    if (thing.again) mark("PRODUCT", list[thing.again.at]!.from, list[thing.again.end]!.to, thing.value, start);
    // "two blouses, one M one L": the first number is only the sum of the others.
    const counts = parts.filter(({ kind }) => kind === "QUANTITY"), isSum = counts.length > 2 && Number(counts[0]!.value) === counts.slice(1).reduce((sum, one) => sum + Number(one.value), 0);
    if (isSum) mark("QUANTITY", list[counts[0]!.at]!.from, list[counts[0]!.end]!.to, counts[0]!.value, start);
    for (const part of parts) {
      if (isSum && part === counts[0]) continue;
      const key = part.kind === "COLOR" ? "color" : part.kind === "SIZE" ? "size" : "quantity", value = part.kind === "QUANTITY" ? Number(part.value) : part.value;
      // "e kuqe M dhe e zezë L": a second colour or size begins another piece of the same product.
      if (item[key]) { if (item[key] === value && key !== "quantity") continue; const next = fresh(); if (key === "size" && !parts.some((other) => other.kind === "COLOR" && other.at > part.at)) next.color = item.color; if (key === "color" && !parts.some((other) => other.kind === "SIZE" && other.at > part.at)) next.size = item.size; item = next; items.push(item); }
      (item as Record<string, unknown>)[key] = value; mark(part.kind, list[part.at]!.from, list[part.end]!.to, part.value, items.length - 1);
    }
    // "M dhe L, të dyja të zeza": what is said once at the end counts for all of them.
    const group = items.slice(start); for (const key of ["color", "size"] as const) { const values = new Set(group.map((one) => one[key]).filter(Boolean)); if (values.size === 1) for (const one of group) one[key] ??= [...values][0]!; }
  }
  for (const item of items) {
    item.quantity ||= 1;
    // Several products fit to the words: the colour and the size decide, and if they can't, a person does.
    if (item.others) { const fit = known.filter((one) => item.others!.includes(one.id) && (!item.color || one.colors.includes(item.color)) && (!item.size || one.sizes.includes(item.size))); item.product = fit.length === 1 ? fit[0]!.id : null; if (item.product) delete item.others; else if (fit.length > 1) item.others = fit.map(({ id }) => id); }
  }
  const votes = (Object.keys(common) as Language[]).map((language) => [language, even.filter((word) => common[language].has(word)).length + (language === "sq" && /[ëç]/.test(message) ? 1 : 0) + (language === "de" && /[äöüß]/.test(message) ? 1 : 0)] as const).sort((a, b) => b[1] - a[1]);
  const isQuestion = /\?|\b(sa kushton|cmimi|a keni|a ka|how much|do you have|wie viel|haben sie|preis)\b/.test(`${text}${message.includes("?") ? "?" : ""}`), isOrder = /\b(porosi\w*|porosit\w*|dua|du|desha|deshta|deshiroj|marr|ma dergo\w*|dergoma\w*|dergo\w*|order|buy|take|want|would like|like to|send|bestell\w*|mochte|hatte gern\w*|nehme|brauche)\b/.test(text) || Boolean(phone || street);
  return { language: votes[0]![1] > 0 ? votes[0]![0] : "sq", wants: items.some((one) => one.product || one.others || one.color || one.size) ? (isOrder ? "ORDER" : isQuestion ? "QUESTION" : "ORDER") : "OTHER", items: items.filter((one) => one.product || one.others || one.color || one.size), name, phone, city, street, body, marks: marks.sort((a, b) => a.from - b.from) };
}
