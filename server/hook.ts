import { createHmac } from "node:crypto";
import { lookup } from "node:dns";
import { request as plain } from "node:http";
import { request as secure } from "node:https";
import { BlockList, isIP } from "node:net";
import { Problem } from "./errors";

/** Addresses inside a network. A workflow must not be a way to look behind the walls of the server. */
const inside = new BlockList();
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3]] as const) inside.addSubnet(net, bits);
for (const [net, bits] of [["::", 127], ["64:ff9b::", 96], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8]] as const) inside.addSubnet(net, bits, "ipv6");
export function isInside(address: string): boolean {
  const mapped = /^::ffff:(.+)$/i.exec(address)?.[1];
  if (mapped) { if (isIP(mapped) === 4) return isInside(mapped); const [high, low] = mapped.split(":").map((part) => parseInt(part, 16)); return isInside([high! >> 8, high! & 255, low! >> 8, low! & 255].join(".")); }
  const kind = isIP(address); return kind === 0 || inside.check(address, kind === 6 ? "ipv6" : "ipv4");
}
/** Only for the tests, which have their own small server on this computer. */
const isLocalAllowed = () => process.env.HOOKS_LOCAL === "1";
/** Sends JSON to another program. The address is checked while it connects, so a name can't point somewhere else a moment later. */
export function post(address: string, secret: string, key: string, body: object) {
  const url = new URL(address), text = JSON.stringify(body); if (url.protocol !== "https:" && !isLocalAllowed()) throw new Problem(422, "The address has to begin with https://.");
  const name = url.hostname.replace(/^\[|\]$/g, ""); if (isIP(name) && isInside(name) && !isLocalAllowed()) throw new Problem(422, "This address is inside a private network.");
  return new Promise<number>((done, fail) => {
    const sending = (url.protocol === "https:" ? secure : plain)(url, {
      method: "POST", headers: { "content-type": "application/json", "content-length": Buffer.byteLength(text), "user-agent": "LoomStock", "x-loomstock-key": key, "x-loomstock-signature": `sha256=${createHmac("sha256", secret).update(text).digest("hex")}` }, signal: AbortSignal.timeout(8000),
      lookup: (host, options, back) => lookup(host, { ...options, all: true }, (error, list) => { if (error) return back(error, "", 4); const bad = !isLocalAllowed() && list.some((one) => isInside(one.address)); if (bad || !list[0]) return back(new Problem(422, "This address is inside a private network.") as NodeJS.ErrnoException, "", 4); return options.all ? (back as unknown as (error: null, all: typeof list) => void)(null, list) : back(null, list[0].address, list[0].family); }),
    }, (response) => { response.resume(); const status = response.statusCode ?? 0; if (status >= 200 && status < 300) done(status); else fail(new Problem(502, `The other program answered with ${status}.`)); });
    sending.on("error", (error) => fail(error instanceof Problem ? error : new Problem(502, error.name === "TimeoutError" || error.name === "AbortError" ? "The other program didn’t answer in 8 seconds." : "The other program couldn’t be reached."))); sending.end(text);
  });
}
