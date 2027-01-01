import { answerChats, sendOut } from "./chats";
import { keepDemosReady, sweep } from "./demo";
import { hearSignals, runFlows, startDaily } from "./flows";

/** One round: answer the chats, hear what happened, take the next steps, send what was written. It goes on as long as there is something to do. */
export async function work() { for (let times = 0; times < 50; times++) { const done = [await answerChats(), await hearSignals(), await runFlows(), await sendOut()]; if (done.every((count) => count === 0)) return; } }
let running: Promise<void> | null = null, isAgain = false;
export function round(): Promise<void> {
  if (running) { isAgain = true; return running; }
  running = work().catch((error: unknown) => console.error("A round failed:", error instanceof Error ? error.message : error)).finally(() => { running = null; if (isAgain) { isAgain = false; void round(); } }); return running;
}
/** Two seconds are short enough for a chat. Cleaning up happens every ten minutes. */
export function startWorker() {
  const tidy = () => sweep().then(keepDemosReady).catch((error: unknown) => console.error("Cleaning up failed:", error instanceof Error ? error.message : error));
  void tidy(); setInterval(() => void tidy(), 10 * 60_000).unref(); setInterval(() => void round(), 2000).unref();
  const daily = () => startDaily().catch((error: unknown) => console.error("The daily workflows failed:", error instanceof Error ? error.message : error)); void daily(); setInterval(() => void daily(), 60_000).unref();
}
