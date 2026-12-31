/** What people write on Instagram, WhatsApp and Viber, in Albanian, English and German. Everything is lower case and without accents. */
export type Language = "sq" | "en" | "de";
export const plain = (text: string) => text.toLowerCase().replace(/ß/g, "ss").normalize("NFD").replace(/\p{M}/gu, "");

/** Colours with their names and the value that stands for them. */
export const colors: { id: string; hex: string; sq: string; en: string; de: string; words: string[] }[] = [
  { id: "black", hex: "#1b1a1c", sq: "e zezë", en: "black", de: "schwarz", words: ["zi", "zeze", "zeza", "zinj", "black", "schwarz", "schwarze", "schwarzes", "schwarzen"] },
  { id: "white", hex: "#f7f6f2", sq: "e bardhë", en: "white", de: "weiß", words: ["bardhe", "bardha", "bardh", "white", "weiss", "weisse", "weisses", "weissen"] },
  { id: "cream", hex: "#efe3cb", sq: "krem", en: "cream", de: "creme", words: ["krem", "kreme", "cream", "creme", "ecru"] },
  { id: "beige", hex: "#d3bb98", sq: "bezhë", en: "beige", de: "beige", words: ["bezhe", "bezh", "beige", "sand"] },
  { id: "brown", hex: "#6f4a32", sq: "kafe", en: "brown", de: "braun", words: ["kafe", "kafja", "brown", "braun", "braune", "braunes", "braunen"] },
  { id: "rust", hex: "#b5522b", sq: "ndryshk", en: "rust", de: "rost", words: ["ndryshk", "ndryshku", "rust", "rost", "rostrot", "terracotta", "terrakota"] },
  { id: "gray", hex: "#8d8f94", sq: "gri", en: "gray", de: "grau", words: ["gri", "hirit", "hiri", "gray", "grey", "grau", "graue", "graues", "grauen"] },
  { id: "red", hex: "#c0202f", sq: "e kuqe", en: "red", de: "rot", words: ["kuq", "kuqe", "kuqja", "red", "rot", "rote", "rotes", "roten"] },
  { id: "burgundy", hex: "#6d1a2d", sq: "bordo", en: "burgundy", de: "bordeaux", words: ["bordo", "burgundy", "bordeaux", "bordeauxrot", "vishnje"] },
  { id: "pink", hex: "#ea8fb0", sq: "rozë", en: "pink", de: "rosa", words: ["roze", "rozja", "roza", "pink", "rosa"] },
  { id: "orange", hex: "#e8792b", sq: "portokalli", en: "orange", de: "orange", words: ["portokalli", "portokallte", "orange"] },
  { id: "yellow", hex: "#e9c23b", sq: "e verdhë", en: "yellow", de: "gelb", words: ["verdhe", "verdha", "yellow", "gelb", "gelbe", "gelbes", "gelben"] },
  { id: "green", hex: "#2f7a4d", sq: "e gjelbër", en: "green", de: "grün", words: ["gjelber", "gjelbert", "gjelbra", "jeshile", "jeshil", "green", "grun", "grune", "grunes", "grunen", "gruen"] },
  { id: "olive", hex: "#767a3c", sq: "ulliri", en: "olive", de: "oliv", words: ["ulliri", "ullirit", "olive", "oliv", "olivgrun", "khaki"] },
  { id: "blue", hex: "#2a5caa", sq: "blu", en: "blue", de: "blau", words: ["blu", "blue", "blau", "blaue", "blaues", "blauen"] },
  { id: "navy", hex: "#1c2a4a", sq: "blu e errët", en: "navy", de: "dunkelblau", words: ["navy", "teget", "marine", "dunkelblau", "dunkelblaue", "dunkelblaues"] },
  { id: "sky", hex: "#9cc3e0", sq: "e kaltër", en: "light blue", de: "hellblau", words: ["kalter", "kalterta", "kaltert", "hellblau", "hellblaue", "hellblaues", "sky"] },
  { id: "lilac", hex: "#a894c9", sq: "vjollcë", en: "lilac", de: "flieder", words: ["vjollce", "lejla", "lila", "lilac", "purple", "flieder"] },
];
export const colorOf = (id: string) => colors.find((one) => one.id === id);

export const letterSizes = ["XS", "S", "M", "L", "XL", "XXL"];
export const sizeWords: Record<string, string> = { small: "S", medium: "M", large: "L", mesatare: "M", mesatar: "M", klein: "S", mittel: "M", gross: "L", "3xl": "XXL", "2xl": "XXL" };
/** The word before a size, so that a lonely "s" or "38" can be trusted. */
export const sizeMarks = new Set(["madhesia", "madhesi", "madhesine", "madhesise", "numri", "numer", "numrin", "nr", "masa", "mase", "masen", "size", "grosse", "groesse", "gr", "grose"]);
export const numbers: Record<string, number> = { nje: 1, ni: 1, dy: 2, dyja: 2, tri: 3, tre: 3, kater: 4, pese: 5, gjashte: 6, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, ein: 1, eine: 1, einen: 1, zwei: 2, drei: 3, vier: 4, funf: 5, sechs: 6 };
export const pieceWords = new Set(["cope", "copa", "cop", "copat", "pcs", "pc", "pieces", "piece", "stuck", "stk", "stueck", "x"]);
export const joins = new Set(["dhe", "edhe", "plus", "and", "und", "sowie", "also", "&", "+"]);
export const nots = new Set(["jo", "not", "nicht", "kein", "keine", "no"]);

export const cities: [name: string, ...words: string[]][] = [
  ["Prishtina", "prishtine", "prishtina", "prishtin"], ["Prizren", "prizren", "prizreni"], ["Peja", "peje", "peja"], ["Gjakova", "gjakove", "gjakova"], ["Gjilan", "gjilan", "gjilani"], ["Ferizaj", "ferizaj", "ferizaji"], ["Mitrovica", "mitrovice", "mitrovica"], ["Podujeva", "podujeve", "podujeva", "besiane"], ["Vushtrri", "vushtrri", "vushtri"], ["Suhareka", "suhareke", "suhareka", "therande"], ["Rahovec", "rahovec", "rahoveci"], ["Lipjan", "lipjan", "lipjani"], ["Malisheva", "malisheve", "malisheva"], ["Drenas", "drenas", "gllogoc"], ["Skenderaj", "skenderaj"], ["Istog", "istog", "istogu"], ["Klina", "kline", "klina"], ["Deçan", "decan", "decani"], ["Kaçanik", "kacanik", "kacaniku"], ["Fushë Kosova", "fushe kosove", "fushe kosova"], ["Obiliq", "obiliq"], ["Kamenica", "kamenice", "kamenica"], ["Viti", "viti"], ["Shtime", "shtime"],
  ["Tirana", "tirane", "tirana"], ["Durrës", "durres", "durresi"], ["Shkodra", "shkoder", "shkodra"], ["Vlora", "vlore", "vlora"], ["Elbasan", "elbasan"], ["Kukës", "kukes"], ["Skopje", "shkup", "skopje"], ["Tetovo", "tetove", "tetova", "tetovo"], ["Gostivar", "gostivar"], ["Vienna", "wien", "vienna", "vjene"], ["Munich", "munchen", "muenchen", "munich", "mynih"], ["Berlin", "berlin"], ["Zurich", "zurich", "zuerich", "zyrih"], ["Stuttgart", "stuttgart"], ["Hamburg", "hamburg"], ["London", "london", "londer"],
];
/** Words that show the language and don't mean anything else here. */
export const common: Record<Language, Set<string>> = {
  sq: new Set("pershendetje pershnetje pershendetje tung mirdita miredita mirembrema a e i te ne me per nje dhe edhe eshte osht ka keni kini dua du desha deshta porosi porosis mund munda faleminderit flm rrofsh sa kushton cmimi qe se nga si jam emri adresa rruga dergoni dergo cope".split(" ")),
  en: new Set("hi hello hey the a and is do you have i want would like please thanks thank how much price for my name address send can could to in it this order".split(" ")),
  de: new Set("hallo guten tag ich mochte hatte gerne bitte danke und der die das ein eine einen in mit haben sie noch wie viel kostet preis fur mein name adresse nach ist grosse stuck".split(" ")),
};
