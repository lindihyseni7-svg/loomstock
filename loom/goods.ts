import { catalogue } from "./catalogue";
import type { Pattern } from "./patterns";
import type { Care } from "./texts";
import type { Language } from "./words";

/** The made-up goods with everything that customers don’t write: price, pattern, fabric and texts. */
type Good = { pattern: Pattern; price: string; material: string; often: number; notes: Record<Language, string>; care: Care[] };
const more: Record<string, Good> = {
  luna: { pattern: "DRESS", price: "45.00", material: "Viscose crepe", often: 9, care: ["WASH_30", "NO_DRYER", "IRON_LOW"], notes: { sq: "Fustan midi me mëngë të shkurta dhe qafë të rrumbullakët. Bie lehtë dhe nuk rrudhoset shumë.", en: "A midi dress with short sleeves and a round neck. It falls softly and hardly creases.", de: "Ein Midikleid mit kurzen Ärmeln und rundem Ausschnitt. Es fällt weich und knittert kaum." } },
  vera: { pattern: "DRESS", price: "52.00", material: "Viscose crepe", often: 6, care: ["WASH_30", "NO_DRYER", "IRON_LOW"], notes: { sq: "Fustan me mbështjellje dhe rrip në bel.", en: "A wrap dress with a belt at the waist.", de: "Ein Wickelkleid mit Gürtel in der Taille." } },
  mira: { pattern: "SHIRT", price: "34.00", material: "Cotton poplin", often: 6, care: ["WASH_40", "IRON"], notes: { sq: "Këmishë klasike nga pambuku, me jakë dhe kopsa.", en: "A classic cotton shirt with a collar and buttons.", de: "Ein klassisches Baumwollhemd mit Kragen und Knöpfen." } },
  nora: { pattern: "BLOUSE", price: "29.50", material: "Viscose crepe", often: 7, care: ["WASH_30", "NO_DRYER", "IRON_LOW"], notes: { sq: "Bluzë e lehtë me mëngë të gjata tre të katërtat.", en: "A light blouse with three-quarter sleeves.", de: "Eine leichte Bluse mit Dreiviertelärmeln." } },
  lea: { pattern: "SKIRT", price: "27.00", material: "Linen blend", often: 4, care: ["WASH_30", "IRON"], notes: { sq: "Fund midi në formë A nga përzierje liri.", en: "An A-line midi skirt from a linen blend.", de: "Ein ausgestellter Midirock aus einer Leinenmischung." } },
  teo: { pattern: "TROUSERS", price: "39.00", material: "Linen blend", often: 5, care: ["WASH_30", "IRON"], notes: { sq: "Pantallona të drejta me bel të lartë.", en: "Straight trousers with a high waist.", de: "Gerade Hose mit hoher Taille." } },
  dita: { pattern: "JACKET", price: "68.00", material: "Cotton twill", often: 3, care: ["WASH_30", "NO_BLEACH", "IRON"], notes: { sq: "Xhaketë e shkurtër për ditë me erë.", en: "A short jacket for windy days.", de: "Eine kurze Jacke für windige Tage." } },
  fole: { pattern: "CUSHION", price: "14.00", material: "Cotton twill", often: 4, care: ["WASH_40", "IRON"], notes: { sq: "Këllëf jastëku me hapje në pjesën e pasme.", en: "A cushion cover that opens at the back.", de: "Ein Kissenbezug mit Hotelverschluss." } },
};
export const goods = catalogue.map((one) => ({ ...one, ...more[one.id]! }));
