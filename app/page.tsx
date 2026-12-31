import Link from "next/link";
import type { ReactNode } from "react";
import { DemoButton } from "@/components/account";
import { Garment } from "@/components/garment";
import { LiveCut, LiveMessage } from "@/components/live";
import { ButtonLink, Logo } from "@/components/ui";

const steps = [
  ["A message comes in", "Copy it from Instagram, WhatsApp or Viber, or let a program send it. Spelling mistakes, missing dots and dialect are normal."],
  ["You check the order", "Clothes, colour, size, name, phone and address are filled in. You change what is wrong and copy the answer into the chat."],
  ["The shelf says yes or no", "What is there is reserved at once. Two people can’t get the same last dress."],
  ["The rest goes to the cutting table", "Sizes that people wait for are laid on the fabric and cut from one roll, so the colour is the same."],
  ["The courier brings the money", "Upload the list of the courier. LoomStock shows which parcel was paid, and where some euros are missing."],
];
const users: [string, string, "DRESS" | "SHIRT" | "CUSHION", string][] = [
  ["Ateliers that sew themselves", "They sell in the chat and cut in the back room. The waiting orders tell them what to cut today.", "DRESS", "#c0202f"],
  ["Boutiques that buy ready clothes", "Without fabric it works too: messages, stock by size and colour, parcels and money.", "SHIRT", "#8fc1e8"],
  ["Home textiles", "Cushions and covers have sizes in centimetres instead of letters. The sewing pattern follows them.", "CUSHION", "#b5522b"],
];
const questions: [string, string][] = [
  ["Is it connected to Instagram or WhatsApp?", "No. You paste a message, and you copy the answer back. That needs no approval from Meta and no business account. If you have a program that receives messages, it can send them to LoomStock with an API key."],
  ["Does it use an AI service?", "No. The reader is a set of rules with a dictionary for Albanian, English and German. No message leaves the server. When it isn’t sure, it asks you and doesn’t guess."],
  ["How often does it read a message right?", "Messages differ too much for an honest percentage. On 20 messages it had never seen, it got 36 of 41 facts on the first try. After that, the mistakes were repaired. That is why you always see the order before it is written."],
  ["Can I give the layout to my cutter?", "You can print it, or save it as SVG in real size for a plotter. The sewing patterns inside are simple. They are good for planning metres, but not a replacement for the patterns of your own cutter."],
  ["Can I bring my products to Shopify?", "You can export a CSV file with the columns that Shopify asks for. It wasn’t tested with a real Shopify store, so the products arrive as drafts for you to look at."],
  ["What does it cost?", "Nothing. It is open source, and you can run it on your own server with Docker and PostgreSQL."],
];
const Feature = ({ title, children }: { title: string; children: ReactNode }) => <div><h3 className="head text-xl">{title}</h3><p className="mt-1.5 text-soft">{children}</p></div>;
const Shot = ({ src, alt, width, height }: { src: string; alt: string; width: number; height: number }) => <img src={src} alt={alt} width={width} height={height} loading="lazy" className="h-auto w-full rounded-lg border-[1.5px] border-ink" />; // eslint-disable-line @next/next/no-img-element

export default function Page() {
  return <>
    <a href="#main" className="sr-only z-50 bg-ink px-4 py-2 text-white focus:not-sr-only focus:fixed">Skip to the content</a>
    <main>
    <div className="pinked gingham bg-rose pb-24 text-white [--check:88px] [--weave:rgb(120_0_50/.16)]">
      <header className="wrap flex flex-wrap items-center gap-x-7 gap-y-2 py-5"><Logo light /><nav aria-label="Start" className="ml-auto flex items-center gap-x-6 font-semibold"><a href="#cutting" className="underline-offset-4 hover:underline max-md:hidden">Cutting</a><a href="#shop" className="underline-offset-4 hover:underline max-md:hidden">A day in the shop</a><a href="#questions" className="underline-offset-4 hover:underline max-md:hidden">Questions</a><Link href="/login" className="underline-offset-4 hover:underline">Log in</Link></nav></header>
      <div id="main" className="wrap grid grid-cols-[minmax(0,1fr)] items-start gap-x-14 gap-y-10 pt-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:pt-14">
        <div className="lg:sticky lg:top-10"><h1 className="big text-[clamp(44px,6.4vw,84px)]">They write in the chat. You sew.</h1><p className="mt-6 max-w-lg text-xl">LoomStock is for textile shops that sell on Instagram, WhatsApp and Viber. It turns a message into an order, answers with what is on the shelf, and says what to cut from which roll.</p><div className="mt-8 flex flex-wrap items-start gap-3"><DemoButton look="straw">Open the demo shop</DemoButton><ButtonLink href="/register" look="glass">Create a shop</ButtonLink></div><p className="mt-4 text-sm">The demo has made-up customers and 90 days behind it. No account is needed.</p></div>
        <LiveMessage />
      </div>
    </div>
      <section className="wrap grid grid-cols-[minmax(0,1fr)] gap-8 py-20 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14"><h2 className="big text-[clamp(34px,4.4vw,56px)]">The shop is a phone full of messages.</h2><div className="grid gap-5 text-lg"><p>“A e keni në M?” “Sa kushton?” “E dua edhe të zezën.” Orders are written into a notebook. Then the M is sold twice, a parcel comes back because the dress was too small, and nobody knows whether the courier paid for all of them.</p><p>And while people wait for the red one, three metres of the wrong fabric are on the table.</p></div></section>
      <section id="cutting" className="pinked bg-teal pt-20 pb-24 text-white"><div className="wrap grid grid-cols-[minmax(0,1fr)] gap-8"><div className="max-w-3xl"><h2 className="big text-[clamp(34px,4.4vw,56px)]">Lay it closer. Save the metres.</h2><p className="mt-4 text-lg">Choose how many dresses to cut. Your browser tries up to 160 arrangements and keeps the shortest one. Parts are only turned by half a turn, because the threads have to run the same way.</p></div><LiveCut /></div></section>
      <section id="shop" className="wrap py-20"><h2 className="big max-w-2xl text-[clamp(34px,4.4vw,56px)]">One order, from the chat to the door</h2><div className="mt-10 grid grid-cols-[minmax(0,1fr)] items-start gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"><ol className="ml-5 grid">{steps.map(([title, text], index) => <li key={title} className="relative border-l-[3px] border-dashed border-rose pb-8 pl-9 last:border-transparent last:pb-0"><span aria-hidden className="big num absolute top-0 -left-[19px] grid size-9 place-items-center rounded-full bg-rose text-white">{index + 1}</span><h3 className="head text-xl">{title}</h3><p className="mt-1 text-soft">{text}</p></li>)}</ol><div className="grid gap-5"><Shot src="/inbox.webp" width={1360} height={850} alt="The inbox: a message in Albanian, the answer in Albanian, and the order beside it" /><Shot src="/cutting.webp" width={1360} height={850} alt="The cutting table: which sizes are missing, and how the parts lie on the fabric" /></div></div></section>
      <section className="bg-rose-pale"><div className="wrap grid grid-cols-[minmax(0,1fr)] items-start gap-12 py-20 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]"><Shot src="/product.webp" width={1360} height={850} alt="A product with its stock by colour and size, and how it fits" /><div className="grid gap-7"><h2 className="big text-[clamp(32px,4vw,50px)]">It learns from what comes back.</h2><Feature title="Size advice">Customers write their chest and waist, and LoomStock says the size. When a dress often came back too small, people between two sizes are told to take the larger one.</Feature><Feature title="Colours from a photo">Choose a product photo, and it names the colours in it. The photo is read in your browser.</Feature><Feature title="Texts for posts">Fabric, sizes, care and price become a text in Albanian, English or German. It only says what you entered.</Feature><Feature title="Every number has a history">Sewn, promised, sent, came back, counted: each change of the stock is written down, and nobody can delete it.</Feature></div></div></section>
      <section className="wrap py-20"><h2 className="big text-[clamp(34px,4.4vw,56px)]">Who it is for</h2><div className="mt-10 grid gap-x-10 gap-y-8 md:grid-cols-3">{users.map(([title, text, pattern, hex]) => <div key={title} className="border-t-[3px] border-dashed border-ink pt-6"><Garment pattern={pattern} hex={hex} className="mb-4 h-32" /><h3 className="head text-xl">{title}</h3><p className="mt-1.5 text-soft">{text}</p></div>)}</div></section>
      <section id="questions" className="wrap grid grid-cols-[minmax(0,1fr)] gap-8 pb-24 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]"><h2 className="big text-[clamp(34px,4.4vw,56px)]">Questions</h2><div className="border-t-2 border-dashed border-edge">{questions.map(([title, text]) => <details key={title} className="group border-b-2 border-dashed border-edge py-4"><summary className="head flex items-center justify-between gap-4 text-xl marker:content-none">{title}<span aria-hidden className="text-2xl text-rose transition-transform group-open:rotate-45">+</span></summary><p className="mt-3 max-w-2xl text-lg text-soft">{text}</p></details>)}</div></section>
      <section className="gingham bg-straw py-20 [--check:64px]"><div className="wrap flex flex-wrap items-end justify-between gap-8"><h2 className="big max-w-3xl text-[clamp(38px,5.4vw,70px)]">Read the first message yourself.</h2><div className="flex flex-wrap items-start gap-3"><DemoButton look="main">Open the demo shop</DemoButton><ButtonLink href="/register">Create a shop</ButtonLink></div></div></section>
    </main>
    <footer className="bg-ink text-white"><div className="wrap flex flex-wrap items-center gap-x-8 gap-y-4 py-10"><Logo light /><p className="text-sm">Open source, MIT licence. Example data is made up.</p><nav aria-label="More" className="ml-auto flex flex-wrap gap-6 font-semibold"><a href="https://github.com/lindihyseni7-svg/loomstock" className="underline-offset-4 hover:underline">Code on GitHub</a><Link href="/login" className="underline-offset-4 hover:underline">Log in</Link></nav></div></footer>
  </>;
}
