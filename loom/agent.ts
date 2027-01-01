import { match, type Draft, type Offered } from "./match";
import { alike, read, type Body, type Item, type Known, type Reading } from "./read";
import { colorIn, list, said } from "./reply";
import type { Status } from "./flow";
import { numbers, plain, type Language } from "./words";

/**
 * The agent that answers in a chat. It is a state machine and not a language model: it can only say what stands in the shop,
 * so it can't invent a price or promise a dress that isn't there. What it doesn't understand goes to a person.
 */
export type Sold = Offered & Known & { photoId?: string | null; about?: Partial<Record<Language, string>>; made?: Record<Language, string> };
/** What the shop taught the agent: some ways to ask, and the answer. */
export type Lesson = { id: string; asks: string[]; says: Partial<Record<Language, string>> };
export type Earlier = { id: string; number: number; status: Status; total: string; tracking: string | null; things: string };
export type Shop = { goods: Sold[]; lessons: Lesson[]; shipping: string; name: string; /** What to do when a size is sold out. */ soldOut: "TELL" | "SEW"; /** More pieces than this are for a person. */ most: number; /** How many days a parcel needs, like "1–3". */ days: string | null; orders: Earlier[]; /** Whether somebody will really write when it is back. Without that workflow, the agent doesn’t promise it. */ canTell: boolean };
export type Asked = "WANT" | "PRODUCT" | "COLOR" | "SIZE" | "ADDRESS" | "CONFIRM" | "CANCEL" | "RETURN" | "TELL";
export type State = { language: Language | null; items: Item[]; name: string | null; phone: string | null; city: string | null; street: string | null; body: Body; asked: Asked | null; /** The product they talked about last. */ about: string | null; /** The size they would like to hear about when it is back. */ wish: string | null; unsure: number; isGreeted: boolean };
export const intents = { ORDER: "wants to buy", CHANGE: "changes the order", CONFIRM: "says yes", REFUSE: "says no", PRICE: "asks for a price", STOCK: "asks what is there", PHOTO: "wants a photo", MATERIAL: "asks about the fabric", SIZE: "asks for a size", LIST: "asks what there is", SHIPPING: "asks about delivery", PAYMENT: "asks how to pay", WHERE: "asks where the parcel is", CANCEL: "wants to cancel", RETURN: "wants to send it back", DISCOUNT: "wants a discount", LESSON: "asks something the shop taught", PERSON: "wants a person", ROBOT: "asks whether it is a machine", ANGRY: "isn’t happy", GREETING: "says hello", THANKS: "says thanks", UNCLEAR: "wasn’t understood" } as const;
export type Intent = keyof typeof intents;
export type Action = { kind: "ORDER"; items: { variantId: string; quantity: number }[]; customer: { name: string; phone: string; city: string; street: string } } | { kind: "CANCEL"; orderId: string } | { kind: "RETURN"; orderId: string; number: number } | { kind: "TELL"; variantId: string } | { kind: "PERSON"; reason: string };
export type Say = { text: string; photoId?: string };
export type Turn = { state: State; says: Say[]; action: Action | null; intent: Intent; /** Why it answered like this, for the people of the shop. */ why: string[]; draft: Draft };

export const fresh = (phone: string | null = null): State => ({ language: null, items: [], name: null, phone, city: null, street: null, body: {}, asked: null, about: null, wish: null, unsure: 0, isGreeted: false });

/** The words are looked for between spaces, without accents. Order matters: the first that fits wins. */
const signs: [Intent, RegExp][] = [
  ["ANGRY", / (ankes\w*|mashtr\w*|te demtuar\w*|e demtuar\w*|demtu\w*|e prishur\w*|u prish|prishur|e gabuar\w*|gabim|keq|skandal\w*|turp|s ka ardh\w*|nuk ka ardh\w*|nuk (me |ma |ka )?(ka )?(erdh\w*|mberrit\w*)|broken|damaged|wrong (item|size|dress|color|colour|one|thing)|scam|terrible|awful|complain\w*|never (arrived|came)|(not|hasn t|has not|didn t) (arrive\w*|come)|kaputt\w*|beschwer\w*|falsche\w*|beschadigt\w*|betrug|nicht angekommen) /],
  ["PERSON", / (njeri|shitesi\w*|shitesja|shitesen|pronari\w*|pronar\w*|operator\w*|punonjes\w*|dikend|dike|telefononi|me thirr\w*|real person|a person|(?:me|nje|dua) (?:nje )?person\w*|flas me|flisni me|folur me|human\w*|someone|somebody|speak to|call me|mitarbeiter\w*|mensch\w*|(?:eine?[rn]?|mit) person|jemand\w*|anrufen|ruf\w* mich) /],
  ["ROBOT", / (robot\w*|bot|chatbot|automat\w*|a machine|maschine) /],
  ["RETURN", / (send (\w+ ){0,4}back|send\w* (\w+ ){0,5}zuruck\w*|kthe(j|je|jme|het|he|ni)?|kthim\w*|me kthy|kthy|nderr(oj|o|im|imi|ohet|oni)?|nderrimin|return\w*|exchange|send (it |them )?back|zuruck\w*|umtausch\w*|retoure\w*) /],
  ["CANCEL", / (anul\w*|cancel\w*|storn\w*|mos (e |ma |i )?(dergo\w*|nis\w*)|(nuk|s) (i |e )?(dua|du) (hiq|fare|asnje|ma|me)|don t send|do not send|nicht mehr|abbestell\w*) /],
  ["WHERE", / (ku (eshte|osht|asht|o|mbeti|ka mbet\w*|gjendet)|statusi\w*|gjurm\w*|(kur|a) (me |ma )?(vjen|vije|arrin|mberrin|ma sjell\w*|do te vij\w*|do vij\w*)|a (eshte|osht|u|ka) nis\w*|(porosi\w*|pako\w*|dergesa) (\w+ ){0,2}(ka bo|u bo|ka ndodh\w*|u nis|eshte nis\w*)|(cka|qka|cfare) u bo me (porosi\w*|pako\w*)|(has|was) (\w+ ){0,3}(shipped|sent)|where (is|s|are)|track\w*|order status|when (will|does) (it|my|the)|wo (ist|bleibt|bleiben)|wann kommt|sendungs\w*) /],
  ["DISCOUNT", / (zbritj\w*|zbrit\w*|ulje\w*|me lire|ma lir\w*|discount\w*|cheaper|promo\w*|coupon|rabatt\w*|gunstiger|gutschein\w*) /],
  ["PHOTO", / (foto\w*|fotografi\w*|pamj\w*|picture\w*|photo\w*|pics?|image\w*|bild\w*) /],
  ["SHIPPING", / (post(a|en|es)|dergesa\w*|dergoni|dergohet|transport\w*|shipping|deliver\w*|versand\w*|liefer\w*|sa dite|how long|wie lange) /],
  ["PAYMENT", / (paguaj|pagu\w*|pages\w*|si paguhet|me kart\w*|cash|kesh|payment|pay|card|zahl\w*|karte|bezahl\w*|rechnung) /],
  ["MATERIAL", / (material\w*|pelhur\w*|pambuk\w*|perberj\w*|lahet|lavat\w*|hekuros\w*|made of|fabric|cotton|wash\w*|stoff\w*|baumwoll\w*|wasch\w*|woraus) /],
  ["LIST", / (cka keni|cfare keni|qka keni|ckka keni|cka kini|qka kini|katalog\w*|cka shisni|cfare shisni|modelet|cfare modele|what do you (have|sell)|show me|what else|catalog\w*|was habt ihr|was haben sie|was gibt es|welche modelle) /],
  ["PRICE", / (sa (vjen|vjene|del|dalin|shkon|bohet|behet|behen)|krejt me post\w*|sa krejt|total|altogether|insgesamt|zusammen|sa kushton\w*|sa kushtojn\w*|cmim\w*|qmim\w*|sa (eshte|osht|jan\w*|bon|ben)|sa e keni|how much|price\w*|cost\w*|was kostet|wie viel kostet|kosten|preis\w*|wie teuer) /],
  ["SIZE", / (cila madhesi\w*|cfare madhesi\w*|cilen madhesi|cka madhesi|qfare madhesi|which size|what size|size (chart|guide)|welche gross\w*|a me (rri|shkon|bon|ben)|masat) /],
];
const yes = /^ ?(po|poo+|pos|ok|oke|okej|okay|k|mire|shume mire|ne rregull|dakord|konfirmoj|konfirm\w*|e konfirmoj|sakte|ani|hajt|hajde|bon|vazhdo|patjeter|natyrisht|normal|tamam|posi|yes|yess|yep|yeah|yea|sure|correct|confirm\w*|perfect|of course|please do|ja|jaa|jawohl|jep|genau|passt|richtig|gerne|klar|einverstanden|bestatig\w*) /, no = /^ ?(jo|joo+|yo|jo faleminderit|no|nope|nein|nee|not now|lieber nicht|s ka nevoje|nuk dua|s du) /;
const hello = / (pershendetje\w*|tung\w*|tungjatjeta|hej|hey|hi|hello|hallo|miredita|mirdita|mirembrema|mirmbrama|miremengjes\w*|mirmengjes\w*|guten (tag|morgen|abend)|servus|good (morning|day|evening)|alo) /g, thanks = / (faleminderit\w*|falemnderit\w*|flm|falemners\w*|rrofsh\w*|thanks|thank you|thx|danke\w*|vielen dank) /g;
const buys = / (dua|du|deshiroj|desha|deshta|marr|marr|blej|porosi\w*|porosit\w*|ma (dergo|nis|ruaj)\w*|me (dergo|nis)\w*|dergo(ni)? m\w*|e marr|i marr|order|buy|take|want|i d like|would like|i ll have|send me|nehme|bestell\w*|mochte|hatte gern\w*|kaufen|brauche) /, more = /^ ?(edhe|dhe|plus|poashtu|gjithashtu|also|and|another|add|auch|noch|und|dazu) /, instead = / (jo|ne vend|me mir\w*|ndrysho\w*|nderro\w*|instead|rather|change|actually|lieber|statt\w*|doch) /, drop = / (hiq\w*|pa|hiqeni|remove|without|drop|leave out|ohne|weg|streich\w*) /;
export const flatten = (text: string) => ` ${plain(text).replace(/[’']/g, " ").replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
/** For the workflows: does this message say yes, no, or something else? */
export const yesOrNo = (text: string): "YES" | "NO" | null => { const flat = flatten(text), emoji = /[👍👌✅]/u.test(text); if (flat.trim().split(" ").length > 6) return null; return no.test(flat) ? "NO" : yes.test(flat) || emoji ? "YES" : null; };

const words = {
  sq: { hello: (shop: string) => `Përshëndetje! Këtu është asistenti i ${shop}.`, help: "Mund të më shkruani çka dëshironi, për shembull: fustan i zi në M. Ju tregoj edhe çmimin, madhësinë ose ku është pakoja juaj.", unclear: "Më falni, nuk e kuptova mirë. Cilin produkt, cilën ngjyrë dhe cilën madhësi e dëshironi?", person: "Po ia kaloj një personi nga dyqani. Ju shkruan sapo të jetë i lirë.", sorry: "Më vjen keq për këtë. Po ia kaloj menjëherë një personi nga dyqani.", list: (all: string) => `Kemi këto:\n${all}\n\nCila ju pëlqen?`, price: (name: string, price: string) => `${name} kushton ${price} €.`, there: (all: string) => `E kemi në këto:\n${all}`, has: (what: string, price: string) => `Po, ${what} e kemi. Çmimi: ${price} €.`, gone: (name: string) => `${name} për momentin është shitur e gjitha.`, want: "A ta shënoj porosinë?", which: "Për cilin produkt e keni fjalën?", photo: (name: string) => `Ja ${name}.`, noPhoto: (name: string) => `Për ${name} nuk kam foto këtu. Po ia kaloj një personi që t’jua dërgojë.`, noFacts: (name: string) => `Për materialin e ${name} nuk kam të dhëna. Po ia kaloj një personi.`, shipping: (price: string) => `Posta kushton ${price} €. Pagesa bëhet kur të merrni pakon.`, time: (days: string) => `Pakoja arrin për ${days} ditë pune.`, noTime: "Sa zgjat posta nuk e di saktë. Po pyes një person nga dyqani.", pay: "Paguani me para në dorë, kur të merrni pakon.", discount: "Çmimet nuk mund t’i ndryshoj vetë. Po ia kaloj një personi.", robot: "Jam asistent automatik, jo njeri. Di çka ka në dyqan, çka kushton dhe ku është pakoja juaj. Nëse doni një person, shkruani “njeri”.", many: "Për kaq shumë copë ju ndihmon më mirë një person. Po ia kaloj.", check: "Po e përmbledh:", ok: "A është në rregull? Shkruani PO dhe e shënoj porosinë.", ordered: (number: number) => `Porosia ${number} u shënua. Ju shkruajmë kur të niset. Faleminderit!`, sewn: (number: number) => `Porosia ${number} u shënua. Po e qepim për ju, prandaj zgjat pak më shumë. Ju shkruajmë kur të niset.`, taken: "Na vjen keq, dikush e mori të fundit para pak çastesh.", tell: (what: string) => `A dëshironi t’ju shkruajmë kur ${what} të vijë përsëri?`, told: "Mirë, ju shkruajmë sapo të vijë.", okNo: "Në rregull. Nëse doni diçka tjetër, vetëm shkruani.", change: "Mirë. Çka ta ndryshoj?", none: "Nuk gjej porosi me këtë numër telefoni. Po ia kaloj një personi.", where: { DRAFT: "po qepet", CONFIRMED: "po përgatitet", PACKED: "është paketuar dhe pret postën", SENT: "është nisur", DELIVERED: "është dorëzuar", CANCELLED: "është anuluar", RETURNED: "është kthyer" }, order: (number: number) => `Porosia ${number}`, track: (code: string) => `Numri i pakos: ${code}.`, cancel: (number: number, things: string) => `A ta anuloj porosinë ${number} (${things})? Shkruani PO ose JO.`, cancelled: (number: number) => `Porosia ${number} u anulua.`, late: (number: number) => `Porosia ${number} është nisur, prandaj nuk mund ta anuloj më. Po ia kaloj një personi.`, back: (number: number, things: string) => `E keni fjalën për porosinë ${number} (${things})? Na shkruani çka nuk shkoi: e vogël, e madhe, ngjyra, apo diçka tjetër.`, backDone: "E shënova. Një person nga dyqani ju shkruan si ta ktheni ose ta ndërroni.", welcome: "S’ka përse! Nëse duhet diçka, vetëm shkruani.", need: (all: string) => `Më shkruani edhe ${all}.`, address: "Këtë adresë e kemi nga herën e kaluar.", kept: "Të gjitha i mbajta mend.", empty: "Në rregull, e hoqa. Çka dëshironi tjetër?" },
  en: { hello: (shop: string) => `Hello! This is the assistant of ${shop}.`, help: "Tell me what you would like, for example: a black dress in M. I can also tell you prices, your size, or where your parcel is.", unclear: "Sorry, I didn’t get that. Which product, colour and size would you like?", person: "I’m passing this on to a person from the shop. They will write as soon as they can.", sorry: "I’m sorry about that. I’m passing it on to a person from the shop right away.", list: (all: string) => `We have these:\n${all}\n\nWhich one do you like?`, price: (name: string, price: string) => `The ${name} costs ${price} €.`, there: (all: string) => `We have it in these:\n${all}`, has: (what: string, price: string) => `Yes, we have ${what}. It costs ${price} €.`, gone: (name: string) => `The ${name} is sold out right now.`, want: "Shall I write down the order?", which: "Which product do you mean?", photo: (name: string) => `Here is the ${name}.`, noPhoto: (name: string) => `I have no photo of the ${name} here. I’m asking a person to send you one.`, noFacts: (name: string) => `I don’t know the fabric of the ${name}. I’m passing this on to a person.`, shipping: (price: string) => `Delivery costs ${price} €. You pay when you get the parcel.`, time: (days: string) => `The parcel arrives in ${days} working days.`, noTime: "I don’t know exactly how long delivery takes. I’m asking a person from the shop.", pay: "You pay in cash when you get the parcel.", discount: "I can’t change prices myself. I’m passing this on to a person.", robot: "I’m an automatic assistant, not a person. I know what is in the shop, what it costs and where your parcel is. If you’d like a person, write “person”.", many: "For this many pieces a person can help you better. I’m passing it on.", check: "Let me sum up:", ok: "Is that right? Write YES and I’ll place the order.", ordered: (number: number) => `Order ${number} is placed. We’ll write when it is on the way. Thank you!`, sewn: (number: number) => `Order ${number} is placed. We are sewing it for you, so it takes a little longer. We’ll write when it is on the way.`, taken: "Sorry, somebody took the last one a moment ago.", tell: (what: string) => `Shall we write to you when ${what} is back?`, told: "Good, we’ll write as soon as it is back.", okNo: "All right. If you’d like something else, just write.", change: "Sure. What shall I change?", none: "I can’t find an order for this phone number. I’m passing this on to a person.", where: { DRAFT: "is being sewn", CONFIRMED: "is being prepared", PACKED: "is packed and waits for the courier", SENT: "is on the way", DELIVERED: "was delivered", CANCELLED: "was cancelled", RETURNED: "came back" }, order: (number: number) => `Order ${number}`, track: (code: string) => `Tracking number: ${code}.`, cancel: (number: number, things: string) => `Shall I cancel order ${number} (${things})? Write YES or NO.`, cancelled: (number: number) => `Order ${number} is cancelled.`, late: (number: number) => `Order ${number} is on the way, so I can’t cancel it any more. I’m passing this on to a person.`, back: (number: number, things: string) => `Is it about order ${number} (${things})? Please tell us what was wrong: too small, too large, the colour, or something else.`, backDone: "I wrote it down. A person from the shop will tell you how to send it back or exchange it.", welcome: "You’re welcome! Just write if you need anything.", need: (all: string) => `I still need ${all}.`, address: "We have this address from last time.", kept: "I kept everything.", empty: "All right, I took it out. What else would you like?" },
  de: { hello: (shop: string) => `Hallo! Hier ist der Assistent von ${shop}.`, help: "Schreiben Sie mir, was Sie möchten, zum Beispiel: schwarzes Kleid in M. Ich sage Ihnen auch Preise, Ihre Größe oder wo Ihr Paket ist.", unclear: "Entschuldigung, das habe ich nicht verstanden. Welches Produkt, welche Farbe und welche Größe möchten Sie?", person: "Ich gebe das an eine Person aus dem Geschäft weiter. Sie meldet sich, sobald sie kann.", sorry: "Das tut mir leid. Ich gebe es sofort an eine Person aus dem Geschäft weiter.", list: (all: string) => `Wir haben diese:\n${all}\n\nWas gefällt Ihnen?`, price: (name: string, price: string) => `${name} kostet ${price} €.`, there: (all: string) => `Wir haben es so:\n${all}`, has: (what: string, price: string) => `Ja, ${what} haben wir. Preis: ${price} €.`, gone: (name: string) => `${name} ist gerade ausverkauft.`, want: "Soll ich die Bestellung aufschreiben?", which: "Welches Produkt meinen Sie?", photo: (name: string) => `Hier ist ${name}.`, noPhoto: (name: string) => `Von ${name} habe ich hier kein Foto. Eine Person schickt Ihnen eins.`, noFacts: (name: string) => `Zum Stoff von ${name} weiß ich nichts. Ich gebe es an eine Person weiter.`, shipping: (price: string) => `Der Versand kostet ${price} €. Sie bezahlen, wenn das Paket ankommt.`, time: (days: string) => `Das Paket kommt in ${days} Werktagen an.`, noTime: "Wie lange der Versand dauert, weiß ich nicht genau. Ich frage eine Person aus dem Geschäft.", pay: "Sie bezahlen bar, wenn das Paket ankommt.", discount: "Preise kann ich nicht selbst ändern. Ich gebe es an eine Person weiter.", robot: "Ich bin ein automatischer Assistent, kein Mensch. Ich weiß, was da ist, was es kostet und wo Ihr Paket ist. Wenn Sie eine Person möchten, schreiben Sie „Mensch“.", many: "Bei so vielen Stücken hilft Ihnen eine Person besser. Ich gebe es weiter.", check: "Ich fasse zusammen:", ok: "Stimmt das so? Schreiben Sie JA, dann nehme ich die Bestellung auf.", ordered: (number: number) => `Bestellung ${number} ist aufgenommen. Wir schreiben, wenn sie unterwegs ist. Danke!`, sewn: (number: number) => `Bestellung ${number} ist aufgenommen. Wir nähen sie für Sie, deshalb dauert es etwas länger. Wir schreiben, wenn sie unterwegs ist.`, taken: "Leider hat gerade jemand das letzte Stück genommen.", tell: (what: string) => `Sollen wir Ihnen schreiben, wenn ${what} wieder da ist?`, told: "Gut, wir schreiben, sobald es wieder da ist.", okNo: "In Ordnung. Wenn Sie etwas anderes möchten, schreiben Sie einfach.", change: "Gern. Was soll ich ändern?", none: "Zu dieser Telefonnummer finde ich keine Bestellung. Ich gebe es an eine Person weiter.", where: { DRAFT: "wird genäht", CONFIRMED: "wird vorbereitet", PACKED: "ist verpackt und wartet auf die Post", SENT: "ist unterwegs", DELIVERED: "wurde zugestellt", CANCELLED: "wurde storniert", RETURNED: "kam zurück" }, order: (number: number) => `Bestellung ${number}`, track: (code: string) => `Sendungsnummer: ${code}.`, cancel: (number: number, things: string) => `Soll ich Bestellung ${number} (${things}) stornieren? Schreiben Sie JA oder NEIN.`, cancelled: (number: number) => `Bestellung ${number} ist storniert.`, late: (number: number) => `Bestellung ${number} ist schon unterwegs, deshalb kann ich sie nicht mehr stornieren. Ich gebe es an eine Person weiter.`, back: (number: number, things: string) => `Geht es um Bestellung ${number} (${things})? Bitte schreiben Sie, was nicht gepasst hat: zu klein, zu groß, die Farbe oder etwas anderes.`, backDone: "Ich habe es notiert. Eine Person aus dem Geschäft schreibt Ihnen, wie Sie es zurückschicken oder umtauschen.", welcome: "Gern geschehen! Schreiben Sie einfach, wenn Sie etwas brauchen.", need: (all: string) => `Ich brauche noch ${all}.`, address: "Diese Adresse haben wir vom letzten Mal.", kept: "Ich habe mir alles gemerkt.", empty: "In Ordnung, das ist raus. Was möchten Sie noch?" },
} as const;
export const speak = (language: Language | null) => words[language ?? "sq"];

/** Finds the lesson whose question has all its words in the message. */
export function findLesson(text: string, lessons: Lesson[]): Lesson | null {
  const has = flatten(text).trim().split(" "); let best: { lesson: Lesson; size: number } | null = null;
  for (const lesson of lessons) for (const ask of lesson.asks) { const wanted = flatten(ask).trim().split(" ").filter(Boolean); if (wanted.length === 0 || !wanted.every((word) => has.some((other) => other === word || (word.length > 3 && alike(other, word) > 0)))) continue; if (!best || wanted.length > best.size) best = { lesson, size: wanted.length }; }
  return best?.lesson ?? null;
}
const explicit = (reading: Reading, item: number) => reading.marks.some((mark) => mark.kind === "QUANTITY" && mark.item === item);
/** Puts new words into what is known already: "in black" answers a question, "also a blouse" adds something, "no, L" corrects. */
function merge(state: State, reading: Reading, flat: string): Item[] {
  let items = state.items.map((one) => ({ ...one })); const isMore = more.test(flat), isInstead = instead.test(flat);
  if (drop.test(flat) && reading.items.some(({ product }) => product)) { const gone = reading.items.map(({ product }) => product), left = items.filter(({ product }) => !gone.includes(product)); if (left.length < items.length) return left; }
  for (const [index, one] of reading.items.entries()) {
    const counted = explicit(reading, index), open = items.findLast((item) => !item.product || !item.color || !item.size), last = items.at(-1);
    if (!one.product && !one.others) {
      const target = state.asked === "COLOR" || state.asked === "SIZE" || state.asked === "PRODUCT" ? (open ?? last) : last;
      if (!target) { items.push({ ...one }); if (state.about) items.at(-1)!.product = state.about; continue; }
      if (isMore && target.product && target.color && target.size) { items.push({ product: target.product, color: one.color ?? target.color, size: one.size ?? target.size, quantity: one.quantity }); continue; }
      if (one.color) target.color = one.color; if (one.size) target.size = one.size; if (counted) target.quantity = one.quantity; continue;
    }
    if (!one.product) { if (open && !open.product) Object.assign(open, { color: one.color ?? open.color, size: one.size ?? open.size, others: one.others }); else items.push({ ...one }); continue; }
    const blank = items.find((item) => !item.product), same = items.findLast((item) => item.product === one.product && (!item.color || !one.color || item.color === one.color || isInstead) && (!item.size || !one.size || item.size === one.size || isInstead));
    const target = blank ?? (isMore && same?.color && same.size && (one.color || one.size) ? null : same);
    if (target) { target.product = one.product; delete target.others; if (one.color) target.color = one.color; if (one.size) target.size = one.size; if (counted) target.quantity = one.quantity; continue; }
    if (isInstead && items.length === 1 && !isMore) items = [{ ...one, color: one.color ?? items[0]!.color, size: one.size ?? items[0]!.size, quantity: counted ? one.quantity : items[0]!.quantity }]; else items.push({ ...one });
  }
  return items;
}
/** When only the address is open, a plain line like "arta testi, prizren, rruga test 5" is enough, also in small letters. */
function fillAddress(state: State, reading: Reading, text: string) {
  if (/\?/.test(text) || drop.test(flatten(text)) || instead.test(flatten(text))) return;
  let bare = text; for (const mark of reading.marks) bare = `${bare.slice(0, mark.from)}${"|".repeat(mark.to - mark.from)}${bare.slice(mark.to)}`;
  const parts = bare.split(/[,;\n|]+/).map((part) => part.replace(/^\s*(emri(?: im)?|name|my name is|adresa|adresse|address|une jam|unë jam|jam|i am|i m|ich bin|mein name ist)\s*:?\s+/i, "").replace(/^[\s.:-]+|[\s.:-]+$/g, "")).filter((part) => part.length > 1), small = /^(ne|në|tel|telefoni|dhe|and|und|nga|from|aus|rruga|rr|nr)$/i, title = (part: string) => part.split(/\s+/).map((word) => word[0]!.toUpperCase() + word.slice(1)).join(" ");
  for (const part of parts) {
    const letters = part.split(/\s+/); if (small.test(part) || yes.test(flatten(part)) || no.test(flatten(part))) continue;
    if (!state.name && letters.length <= 3 && letters.every((word) => /^[\p{L}’'-]{2,}$/u.test(word))) state.name = title(part);
    else if (!state.city && letters.length <= 2 && letters.every((word) => /^[\p{L}-]{3,}$/u.test(word))) state.city = title(part);
    else if (!state.street && part.length > 3) state.street = part;
  }
}

/** One message in, the answer out. It changes nothing itself: the server does what stands in `action`. */
export function answer(before: State, text: string, shop: Shop): Turn {
  const reading = read(text, shop.goods), flat = flatten(text), state: State = { ...before, items: before.items.map((one) => ({ ...one })), body: { ...before.body, ...reading.body } }, why: string[] = [], says: Say[] = [], isFirst = !before.isGreeted, decided = yesOrNo(text);
  // The language may change in the middle of a chat, but "ok" or "M" don't say anything about it.
  const heard = heardLanguage(text, reading); if (heard) state.language = heard; state.language ??= reading.language; const language = state.language, say = speak(language), base = said[language], nameOf = (id: string | null) => shop.goods.find((one) => one.id === id)?.name ?? "", titleOf = (item: { product: string | null; color: string | null; size: string | null }) => [nameOf(item.product), item.color && colorIn(language, item.color), item.size].filter(Boolean).join(", ");
  for (const key of ["name", "phone", "city", "street"] as const) if (reading[key]) state[key] = reading[key];
  const draftOf = () => match({ ...state, items: state.items }, shop.goods, shop.shipping);
  const finish = (intent: Intent, action: Action | null = null): Turn => { if (intent !== "UNCLEAR") state.unsure = 0; state.isGreeted = true; if (isFirst && says.length > 0 && intent !== "GREETING") says[0] = { ...says[0]!, text: `${say.hello(shop.name)}\n\n${says[0]!.text}` }; return { state, says, action, intent, why, draft: draftOf() }; };
  const pass = (intent: Intent, line: string, reason: string) => { says.push({ text: line }); state.asked = null; return finish(intent, { kind: "PERSON", reason }); };
  /** Says what comes next for the order: a question, the summary, or that something is sold out. */
  const goOn = (intent: Intent, lead: string[] = []): Turn => {
    // Where only one colour or size is left, there is nothing to choose. The summary shows it, so nobody gets a surprise.
    for (const [index, line] of draftOf().lines.entries()) { if (line.problem === "COLOR" && line.instead.length === 1) state.items[index]!.color = line.instead[0]!; }
    for (const [index, line] of draftOf().lines.entries()) { if (line.problem === "SIZE" && line.instead.length === 1 && !line.advice) state.items[index]!.size = line.instead[0]!; }
    const draft = draftOf(), pieces = state.items.reduce((sum, { quantity }) => sum + quantity, 0), lines = [...lead];
    if (state.items.length === 0) { says.push({ text: [...lines, say.help].join("\n\n") }); state.asked = null; return finish(intent); }
    if (pieces > shop.most) { why.push(`${pieces} pieces are more than the ${shop.most} the agent may sell alone`); return pass(intent, say.many, `Wants ${pieces} pieces`); }
    for (const [index, line] of draft.lines.entries()) if (line.advice) { state.items[index]!.size = line.advice.size; lines.push(base.advice(line.name!, line.advice.size, line.advice.second, line.advice.fit === "SMALL")); why.push(`Size ${line.advice.size} from the body measures${line.advice.fit === "SMALL" ? ", and because this one often came back too small" : ""}`); }
    // One question at a time, and always about the first thing that is open.
    const open = draft.lines.find(({ problem }) => problem && !(problem === "SHORT" && shop.soldOut === "SEW")), at = open ? draft.lines.indexOf(open) : -1, color = (id: string) => colorIn(language, id);
    if (open) {
      const title = [open.name, open.color && color(open.color), open.size].filter(Boolean).join(", ");
      if (open.problem === "PRODUCT") { state.asked = "PRODUCT"; lines.push(base.which(open.instead.map(nameOf))); why.push("The words fit to several products"); }
      if (open.problem === "COLOR") { state.asked = "COLOR"; lines.push(base.color(open.name!, open.instead.map(color))); why.push(`Colours of ${open.name} with free pieces: ${open.instead.join(", ") || "none"}`); }
      if (open.problem === "SIZE") { state.asked = "SIZE"; lines.push(base.size(open.name!, open.instead)); why.push(`Sizes with free pieces: ${open.instead.join(", ") || "none"}`); }
      if (open.problem === "NO_COLOR" || open.problem === "NO_SIZE") { state.asked = open.problem === "NO_COLOR" ? "COLOR" : "SIZE"; lines.push(`${base.no(title)}${base.instead(open.problem === "NO_COLOR" ? open.instead.map(color) : open.instead)}.`); if (open.problem === "NO_COLOR") state.items[at]!.color = null; else state.items[at]!.size = null; why.push("The shop doesn’t sell this one"); }
      if (open.problem === "SHORT") { why.push(`${open.free} free on the shelf, ${open.quantity} wanted`); lines.push(`${base.short(title, open.free)}${base.instead(open.instead.map(color))}.`); if (shop.canTell && (open.instead.length === 0 || open.free === 0)) { state.asked = "TELL"; state.wish = open.variantId; lines.push(say.tell(title)); } else state.asked = "COLOR"; }
      says.push({ text: lines.join("\n\n") }); return finish(intent);
    }
    const goods = [...draft.lines.map((line) => `• ${line.quantity} × ${[line.name, color(line.color!), line.size].join(", ")}: ${line.price} €${line.quantity > 1 ? ` ${base.price}` : ""}`), base.sum(shop.shipping), base.total(draft.total)].join("\n");
    why.push(...draft.lines.map((line) => (line.problem === "SHORT" ? `${line.name}, ${line.color}, ${line.size} is sold out and will be sewn` : `${line.name}, ${line.color}, ${line.size}: ${line.free} free on the shelf`)));
    if (draft.missing.length > 0) { state.asked = "ADDRESS"; if (before.asked !== "ADDRESS" || JSON.stringify(before.items) !== JSON.stringify(state.items)) lines.push(goods); lines.push(say.need(list(draft.missing.map((key) => base.ask[key]), language === "sq" ? "dhe" : language === "en" ? "and" : "und"))); why.push(`Still open: ${draft.missing.join(", ").toLowerCase()}`); says.push({ text: lines.join("\n\n") }); return finish(intent); }
    state.asked = "CONFIRM"; lines.push(`${say.check}\n${goods}`, `${state.name}, ${state.phone}\n${state.street}, ${state.city}`, `${base.cash} ${say.ok}`); says.push({ text: lines.join("\n\n") }); return finish(intent);
  };

  const found = signs.find(([, pattern]) => pattern.test(flat))?.[0] ?? null, hasGoods = reading.items.length > 0, isShort = flat.trim().split(" ").length <= 6;
  // First of all: people who are angry or want a person never have to talk to a machine.
  if (found === "ANGRY" && before.asked !== "RETURN") { why.push("Words of a complaint"); return pass("ANGRY", say.sorry, `Isn’t happy: ${text.slice(0, 120)}`); }
  if (found === "PERSON") return pass("PERSON", say.person, "Asked for a person");

  if (found === "ROBOT") { says.push({ text: say.robot }); return finish("ROBOT"); }
  if (/ (wholesale|shumic\w*|grosshandel|bulk) | \d{3,} (pieces|cope|copa|stuck|pcs) /.test(flat)) { why.push("Large amounts are for a person"); return pass("PERSON", say.many, `Asks for a large amount: ${text.slice(0, 100)}`); }
  if (!/[\p{L}\p{N}]/u.test(text) && !decided) { says.push({ text: before.isGreeted ? say.welcome : `${say.hello(shop.name)} ${say.help}` }); return finish(before.isGreeted ? "THANKS" : "GREETING"); }
  // "No, make it 3": a number alone changes how many of the last thing.
  const many = !hasGoods && state.items.length > 0 && !reading.phone && flat.trim().split(" ").length <= 7 ? (/^(?: (?:jo|po|no|yes|nein|ja|ok|e di qka|actually|doch))* (?:(?:bone|bo|bon|beni|beje|bej|le te jene|dua|du|make it|make that|i want|i ll take|mach|machen sie|lieber|nehme ich|ich nehme) )?(\d{1,3}|nje|ni|dy|tri|tre|kater|pese|one|two|three|four|five|ein|zwei|drei|vier|funf)(?: (?:cope|copa|pieces|stuck|bitte|please|ju lutem|te lutem))? $/.exec(flat)?.[1] ?? null) : null;
  if (many) {
    const number = numbers[many] ?? Number(many), last = state.items.at(-1)!, good = shop.goods.find(({ id }) => id === last.product);
    if (before.asked === "SIZE" && good?.sizes.includes(many)) last.size = many; else if (number > 0) { last.quantity = number; why.push(`Changed to ${number} pieces`); }
    return goOn("CHANGE");
  }

  // Then the open question.
  if (before.asked === "RETURN") { const order = shop.orders[0]; says.push({ text: say.backDone }); state.asked = null; if (order) return finish("RETURN", { kind: "RETURN", orderId: order.id, number: order.number }); return finish("RETURN", { kind: "PERSON", reason: `Wants to send something back: ${text.slice(0, 120)}` }); }
  if (before.asked && decided && !(decided === "NO" && hasGoods) && !found) {
    if (before.asked === "CANCEL") { const order = shop.orders.find(({ status }) => ["DRAFT", "CONFIRMED", "PACKED"].includes(status)); state.asked = null; if (decided === "YES" && order) { says.push({ text: say.cancelled(order.number) }); why.push(`Order ${order.number} wasn’t sent yet`); return finish("CONFIRM", { kind: "CANCEL", orderId: order.id }); } says.push({ text: say.okNo }); return finish("REFUSE"); }
    if (before.asked === "TELL") { state.asked = null; const wish = state.wish; state.wish = null; state.items = []; if (decided === "YES" && wish) { says.push({ text: say.told }); return finish("CONFIRM", { kind: "TELL", variantId: wish }); } says.push({ text: say.okNo }); return finish("REFUSE"); }
    if (before.asked === "WANT") { if (decided === "YES") { if (state.items.length === 0 && state.about) state.items = [{ product: state.about, color: null, size: null, quantity: 1 }]; if (hasGoods) state.items = merge(state, reading, flat); return goOn("CONFIRM"); } state.asked = null; state.items = []; says.push({ text: say.okNo }); return finish("REFUSE"); }
    if (before.asked === "CONFIRM") {
      if (decided === "NO") { says.push({ text: say.change }); return finish("REFUSE"); }
      const draft = draftOf(), isGood = draft.missing.length === 0 && draft.lines.length > 0 && draft.lines.every(({ problem }) => !problem || (problem === "SHORT" && shop.soldOut === "SEW"));
      if (!isGood || hasGoods) { if (hasGoods) state.items = merge(state, reading, flat); return goOn("CHANGE"); }
      why.push("The customer said yes to the summary", "The server checks the shelf once more while it reserves");
      return finish("CONFIRM", { kind: "ORDER", items: draft.lines.map((line) => ({ variantId: line.variantId!, quantity: line.quantity })), customer: { name: state.name!, phone: state.phone!, city: state.city!, street: state.street! } });
    }
  }

  // What the shop taught comes before the general answers, because the shop knows better.
  const lesson = !hasGoods || found ? findLesson(text, shop.lessons) : null;
  if (lesson && !(before.asked === "ADDRESS" && (reading.street || reading.city))) { const line = lesson.says[language] ?? lesson.says.sq ?? lesson.says.en ?? lesson.says.de; if (line) { why.push(`Taught by the shop: “${lesson.asks[0]}”`); says.push({ text: line }); return finish("LESSON"); } }

  if (found === "WHERE" && shop.orders.length === 0 && state.items.length > 0) { if (shop.days) { says.push({ text: say.time(shop.days) }); return finish("SHIPPING"); } return pass("SHIPPING", say.noTime, "Asks how long delivery takes"); }
  if (found === "WHERE" || found === "CANCEL" || found === "RETURN") {
    const order = found === "CANCEL" ? (shop.orders.find(({ status }) => ["DRAFT", "CONFIRMED", "PACKED"].includes(status)) ?? shop.orders.find(({ status }) => status === "SENT")) : found === "RETURN" ? (shop.orders.find(({ status }) => status === "DELIVERED" || status === "SENT") ?? null) : shop.orders[0];
    if (found === "CANCEL" && state.items.length > 0) { state.items = []; state.asked = null; says.push({ text: say.okNo }); return finish("CANCEL"); }
    if (!order) { why.push("No order with this phone number"); return pass(found, say.none, found === "WHERE" ? "Asks for an order that wasn’t found" : `Wants to ${found === "CANCEL" ? "cancel" : "send back"} something that wasn’t found`); }
    why.push(`Order ${order.number} of this phone number: ${order.status.toLowerCase()}`);
    if (found === "WHERE") { says.push({ text: `${say.order(order.number)} (${order.things}) ${say.where[order.status]}.${order.status === "SENT" && order.tracking ? ` ${say.track(order.tracking)}` : ""}` }); return finish("WHERE"); }
    if (found === "CANCEL") { if (order.status === "SENT") return pass("CANCEL", say.late(order.number), `Wants to cancel order ${order.number}, which is on the way`); state.asked = "CANCEL"; says.push({ text: say.cancel(order.number, order.things) }); return finish("CANCEL"); }
    state.asked = "RETURN"; says.push({ text: say.back(order.number, order.things) }); return finish("RETURN");
  }
  if (found === "DISCOUNT") return pass("DISCOUNT", say.discount, "Asks for a discount");

  const wants = buys.test(flat) || Boolean(reading.street || (reading.phone && hasGoods)), topic = reading.items.find(({ product }) => product)?.product ?? (reading.items.some(({ others }) => others) ? null : (state.items.at(-1)?.product ?? state.about)), good = shop.goods.find(({ id }) => id === topic);
  if (reading.items.some(({ product }) => product)) state.about = topic;
  if (found === "LIST" && !reading.items.some(({ product }) => product)) { const free = shop.goods.filter(({ variants }) => variants.some((one) => one.free > 0)).slice(0, 12); why.push(`${free.length} products with free pieces`); says.push({ text: say.list(free.map((one) => `• ${one.name}: ${one.price} €`).join("\n")) }); return finish("LIST"); }
  if (found === "PHOTO" || found === "MATERIAL") {
    if (!good) { says.push({ text: say.which }); state.asked = "PRODUCT"; return finish(found); }
    // "I want it in M, do you have a photo?" is an order too, but "I want a photo" isn't.
    const isOrder = (wants || Object.keys(reading.body).length > 0) && reading.items.some(({ product, color, size }) => product && (color || size)) && !/ (?:dua|du|want|see|show|mochte|will|shoh|shof)(?: \S+){0,2} (?:foto|photo|pic|bild|image|pamj)/.test(flat), andOrder = (intent: Intent) => { if (!isOrder) return finish(intent); state.items = merge(state, reading, flat); fillAddress(state, reading, text); return goOn(intent); };
    if (found === "PHOTO") { if (good.photoId) { says.push({ text: say.photo(good.name), photoId: good.photoId }); return andOrder("PHOTO"); } why.push("This product has no photo"); return pass("PHOTO", say.noPhoto(good.name), `Wants a photo of ${good.name}`); }
    const facts = [good.about?.[language], good.made?.[language]].filter(Boolean).join("\n"); if (!facts) return pass("MATERIAL", say.noFacts(good.name), `Asks about the fabric of ${good.name}`); why.push("From the page of the product"); says.push({ text: facts }); return andOrder("MATERIAL");
  }
  if (/ (sa dite|sa zgjat|sa shpejt|how long|how many days|how fast|wie lange|wie viele tage|wie schnell) /.test(flat) && !hasGoods) { if (shop.days) { says.push({ text: say.time(shop.days) }); return finish("SHIPPING"); } return pass("SHIPPING", say.noTime, "Asks how long delivery takes"); }
  if (found === "SHIPPING" && !hasGoods && / (shqiperi\w*|gjermani\w*|zvicer\w*|zvicerr\w*|austri\w*|maqedoni\w*|mal te zi|itali\w*|suedi\w*|jashte|abroad|albania|germany|switzerland|austria|macedonia|italy|ausland|deutschland|schweiz|osterreich|albanien) /.test(flat)) { why.push("The shop wrote nothing about other countries"); return pass("SHIPPING", say.person, `Asks about delivery to another country: ${text.slice(0, 100)}`); }
  const service = [found === "SHIPPING" && say.shipping(shop.shipping), found === "PAYMENT" && say.pay].filter((line): line is string => Boolean(line));
  if (service.length > 0 && !hasGoods && !reading.street && !reading.name) { says.push({ text: service[0]! }); return finish(found!); }

  const isQuestion = (found === "PRICE" || reading.wants === "QUESTION" || /\?/.test(text) || / (a keni|a ka|e keni|do you have|is there|haben sie|habt ihr|gibt es) /.test(flat)) && !wants && before.asked !== "CONFIRM" && before.asked !== "ADDRESS";
  if (found === "SIZE" || (Object.keys(reading.body).length > 0 && !hasGoods)) { if (state.items.length === 0 && good) state.items = [{ product: good.id, color: reading.items[0]?.color ?? null, size: null, quantity: 1 }]; else if (hasGoods) state.items = merge(state, reading, flat); if (state.items.length > 0) { state.items.at(-1)!.size = null; const last = state.items.at(-1)!, measured = Object.keys(state.body).some((key) => key !== "height"); if (last.product && !measured) { state.asked = "SIZE"; const all = [...new Set(good?.variants.filter((one) => one.free > 0 && (!last.color || one.color === last.color)).map(({ size }) => size))]; says.push({ text: base.size(nameOf(last.product), all) }); return finish("SIZE"); } return goOn("SIZE"); } }
  if (isQuestion && (hasGoods || (found === "PRICE" && good))) {
    if (!good) { state.items = merge({ ...state, items: [] }, reading, flat); return goOn("STOCK"); }
    const one = reading.items.find(({ product }) => product === good.id) ?? reading.items[0] ?? state.items.at(-1) ?? { product: good.id, color: null, size: null, quantity: 1 }, wish: Item = { product: good.id, color: one.color ?? (reading.items[0]?.product && reading.items[0].product !== state.items.at(-1)?.product ? null : (state.items.at(-1)?.color ?? null)), size: one.size ?? null, quantity: 1 }, checked = match({ items: [wish], body: state.body, name: null, phone: null, city: null, street: null }, [good], shop.shipping).lines[0]!;
    if (state.items.length <= 1) state.items = [wish];
    if (wish.color && wish.size) { if (checked.problem) return goOn("STOCK"); why.push(`${checked.free} free on the shelf`); says.push({ text: [...service, `${say.has(titleOf({ ...wish, color: checked.color }), good.price)} ${say.want}`].join("\n\n") }); state.asked = "WANT"; return finish(found === "PRICE" ? "PRICE" : "STOCK"); }
    if (checked.problem === "NO_COLOR" || checked.problem === "NO_SIZE") return goOn("STOCK");
    const free = good.variants.filter((other) => other.free > 0 && (!wish.color || other.color === checked.color) && (!wish.size || other.size === wish.size)), colors = [...new Set(free.map(({ color }) => color))]; why.push(`${free.length} colours and sizes with free pieces`);
    if (free.length === 0) { says.push({ text: say.gone(titleOf(wish)) }); state.asked = null; return finish("STOCK"); }
    says.push({ text: [...service, `${say.price(good.name, good.price)} ${say.there(colors.map((color) => `• ${colorIn(language, color)}: ${free.filter((other) => other.color === color).map(({ size }) => size).join(", ")}`).join("\n"))}\n\n${say.want}`].join("\n\n") }); state.asked = "WANT"; return finish(found === "PRICE" ? "PRICE" : "STOCK");
  }
  if (found === "PRICE" && state.items.length > 0 && !hasGoods) { const draft = draftOf(); if (draft.lines.every(({ variantId }) => variantId)) return goOn("PRICE", before.asked === "ADDRESS" ? [`${base.sum(shop.shipping)}\n${base.total(draft.total)}`] : []); }
  if (hasGoods && state.items.length === 0 && drop.test(flat) && !wants) { says.push({ text: say.okNo }); return finish("CHANGE"); }
  if (hasGoods) { const had = state.items.length; state.items = merge(state, reading, flat); if (had > 0 && state.items.length === 0) { says.push({ text: say.empty }); state.asked = null; return finish("CHANGE"); } if (before.asked === "ADDRESS" || (!state.name && (reading.phone || reading.street))) fillAddress(state, reading, text); return goOn(had > 0 && before.asked !== "COLOR" && before.asked !== "SIZE" && before.asked !== "PRODUCT" && before.asked !== "WANT" ? "CHANGE" : "ORDER", service); }
  if (before.asked === "ADDRESS") { fillAddress(state, reading, text); const isNew = (["name", "city", "street", "phone"] as const).some((key) => state[key] !== before[key]); if (isNew) return goOn("ORDER"); }
  if (state.items.length > 0 && (reading.name || reading.city || reading.street || reading.phone)) return goOn("CHANGE");
  if (wants && state.items.length > 0) return goOn("ORDER");
  if (wants && good) { state.items = [{ product: good.id, color: null, size: null, quantity: 1 }]; return goOn("ORDER"); }
  if (service.length > 0) { says.push({ text: service[0]! }); return finish(found!); }

  const rest = flat.replace(hello, " ").replace(thanks, " ").trim(), isThanks = thanks.test(flat); thanks.lastIndex = 0; const isHello = hello.test(flat); hello.lastIndex = 0;
  if (isThanks && (rest === "" || isShort)) { says.push({ text: say.welcome }); return finish("THANKS"); }
  if (isHello && (rest === "" || (isShort && rest.split(" ").length <= 3))) { says.push({ text: `${say.hello(shop.name)} ${say.help}` }); return finish("GREETING"); }
  if (decided && isShort && state.items.length > 0) return goOn(decided === "YES" ? "CONFIRM" : "REFUSE");
  if (decided && isShort) { says.push({ text: decided === "YES" ? say.help : say.okNo }); return finish(decided === "YES" ? "CONFIRM" : "REFUSE"); }

  // The second time in a row that it doesn't understand, a person takes over.
  state.unsure++; why.push(state.unsure > 1 ? "Didn’t understand twice in a row" : "No product, no question it knows");
  if (state.unsure > 1) return pass("UNCLEAR", say.person, `Didn’t understand: ${text.slice(0, 120)}`);
  if (before.asked === "ADDRESS" || before.asked === "CONFIRM") { const turn = goOn("UNCLEAR"); return turn; }
  says.push({ text: say.unclear }); return finish("UNCLEAR");
}
/** The language, only when the message really shows one. */
function heardLanguage(text: string, reading: Reading): Language | null {
  const flat = flatten(text), count = (pattern: RegExp) => flat.match(pattern)?.length ?? 0;
  const votes: [Language, number][] = [["sq", count(/(?<= )(e|te|ne|nje|dua|du|dhe|edhe|per|eshte|osht|keni|kam|sa|cka|qka|po|jo|pershendetje|faleminderit|flm|madhesia|kushton|ku|kur|me|tung|miredita|zeze|kuqe|bardhe|porosia|mire)(?= )/g) + (/[ëç]/.test(text) ? 2 : 0)], ["en", count(/(?<= )(the|a|an|i|you|do|is|in|and|please|want|have|how|much|yes|no|hello|hi|size|my|where|would|like|it|for|black|red|white|thanks)(?= )/g)], ["de", count(/(?<= )(ich|das|der|die|ein|eine|in|und|bitte|mochte|haben|sie|wie|viel|ja|nein|hallo|grosse|mein|wo|ist|fur|mir|schwarz|rot|weiss|danke|kostet|was|nehme)(?= )/g) + (/[äöüß]/.test(text) ? 2 : 0)]];
  votes.sort((a, b) => b[1] - a[1]); if (votes[0]![1] === 0 || votes[0]![1] === votes[1]![1]) return votes[0]![1] >= 2 ? reading.language : null; return votes[0]![1] >= 2 || flat.trim().split(" ").length <= 2 ? votes[0]![0] : null;
}
/** After the server tried to write the order. */
export function afterOrder(turn: Turn, result: { number: number; isConfirmed: boolean } | null): Turn {
  const say = speak(turn.state.language);
  if (!result) return { ...turn, says: [{ text: say.taken }], action: null };
  return { ...turn, state: { ...turn.state, items: [], asked: null, wish: null }, says: [{ text: result.isConfirmed ? say.ordered(result.number) : say.sewn(result.number) }] };
}
