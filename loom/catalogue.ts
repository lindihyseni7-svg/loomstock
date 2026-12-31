import type { Known } from "./read";

/** The goods of the made-up shop. The words are what customers write, not what stands on the label. */
export const catalogue: Known[] = [
  { id: "luna", name: "Luna dress", words: ["fustan", "dress", "kleid"], sizes: ["XS", "S", "M", "L", "XL"], colors: ["red", "black", "olive"] },
  { id: "vera", name: "Vera wrap dress", words: ["fustan", "dress", "kleid", "wickelkleid", "mbeshtjellur"], sizes: ["S", "M", "L", "XL"], colors: ["navy", "rust"] },
  { id: "mira", name: "Mira shirt", words: ["kemishe", "shirt", "hemd"], sizes: ["S", "M", "L", "XL"], colors: ["white", "sky", "black"] },
  { id: "nora", name: "Nora blouse", words: ["bluze", "blouse", "bluse"], sizes: ["XS", "S", "M", "L"], colors: ["cream", "pink", "lilac"] },
  { id: "lea", name: "Lea skirt", words: ["fund", "skaj", "skirt", "rock"], sizes: ["S", "M", "L"], colors: ["black", "beige", "green"] },
  { id: "teo", name: "Teo trousers", words: ["pantallona", "pantollona", "trousers", "pants", "hose"], sizes: ["36", "38", "40", "42", "44"], colors: ["navy", "gray", "beige"] },
  { id: "dita", name: "Dita jacket", words: ["xhakete", "xhaket", "jacket", "jacke"], sizes: ["S", "M", "L", "XL"], colors: ["navy", "olive"] },
  { id: "fole", name: "Fole cushion cover", words: ["jastek", "kellef", "cushion", "kissen", "kissenbezug"], sizes: ["45", "60"], colors: ["rust", "cream", "olive"] },
];
