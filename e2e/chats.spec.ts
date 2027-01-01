import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

test.beforeEach(async ({ page }) => { page.on("pageerror", (error) => { throw error; }); await page.addInitScript(() => localStorage.setItem("loomstock-guide", "seen")); });
async function demo(page: Page) { await page.goto("/"); await page.getByRole("button", { name: "Open the demo shop" }).first().click(); await expect(page.getByRole("heading", { name: "Inbox", level: 1 })).toBeVisible({ timeout: 20_000 }); }
const read = async <T>(page: Page, path: string) => (await (await page.request.get(`/api/${path}`)).json()) as T;

test("the agent on the start page sells a dress and says why", async ({ page }) => {
  await page.goto("/"); const chat = page.getByRole("log", { name: "Chat with the agent" }), write = async (text: string) => { await page.getByLabel("Write to the agent").fill(text); await page.getByLabel("Send to the agent").click(); };
  await write("dua fustanin luna te zi M"); await expect(chat.getByText("Luna dress, e zezë, M")).toBeVisible(); await expect(page.getByText("The customer wants to buy.")).toBeVisible();
  await write("Arta Testi, Prizren, rruga Test 5"); await expect(chat.getByText("rruga Test 5, Prizren")).toBeVisible(); await write("po"); await expect(chat.getByText(/502/)).toBeVisible();
});

test("a chat on the simulated phone becomes an order, and then a person takes over", async ({ page }) => {
  await demo(page); await page.goto("/app/chats"); await page.getByRole("button", { name: "Try it as a customer" }).click(); await expect(page.getByText("Simulated phone: nothing leaves this server")).toBeVisible();
  const phone = page.getByLabel("Messages of this chat"), write = async (text: string) => { await page.getByLabel("Write as the customer").fill(text); await page.getByRole("button", { name: "Send", exact: true }).click(); };
  const before = (await read<{ rows: { number: number }[] }>(page, "orders")).rows[0]!.number;
  const { variants } = (await read<{ name: string; variants: { color: string; size: string; onHand: number; reserved: number }[] }[]>(page, "products")).find(({ name }) => name === "Mira shirt")!, { color, size } = variants.find((one) => one.onHand > one.reserved && ["white", "black"].includes(one.color))!;
  await write(`Hello, I want the Mira shirt in ${color}, size ${size}`); await expect(phone.getByText(`• 1 × Mira shirt, ${color}, ${size}`)).toBeVisible({ timeout: 20_000 }); await expect(page.getByLabel("What the agent knows").getByText("It waits for the address.")).toBeVisible();
  await write("John Sample, Prishtina, Test street 5"); await expect(phone.getByText(/Test street 5, Prishtina/)).toBeVisible({ timeout: 20_000 }); await write("yes");
  await expect(page.getByLabel("What the agent knows").getByRole("link", { name: `Order ${before + 1}` })).toBeVisible({ timeout: 20_000 }); await phone.getByText("Why this?").last().click(); await expect(phone.getByText("The customer says yes").last()).toBeVisible();
  await write("this is a scam, I am very angry"); await expect(page.getByText("A person answers now.")).toBeVisible({ timeout: 20_000 }); await page.getByRole("button", { name: "As the shop" }).click(); await page.getByLabel("Write as the shop").fill("This is Test, I look at it now."); await page.keyboard.press("Enter"); await expect(phone.getByText("This is Test, I look at it now.")).toBeVisible();
  await page.getByRole("button", { name: "Give to the agent" }).click(); await expect(page.getByText("A person answers now.")).toBeHidden();
});

test("a workflow is drawn, tried and switched on", async ({ page }) => {
  await demo(page); await page.goto("/app/flows"); await page.getByRole("button", { name: "Empty workflow" }).click(); await expect(page.getByLabel("Name of the workflow")).toBeVisible(); await page.getByLabel("Name of the workflow").fill("Large orders"); const side = page.locator("aside").last();
  await page.getByText("Choose what starts it", { exact: true }).click(); await side.getByLabel("It starts when").selectOption({ label: "An order was written" }); const blocks = page.getByRole("group", { name: "Add a block" });
  await blocks.getByRole("button", { name: "If" }).click(); await side.getByLabel("Look at").selectOption({ index: 1 }); const looked = await side.getByLabel("Look at").inputValue(); expect(looked).not.toBe("");
  await page.getByRole("switch", { name: "This workflow is on" }).click(); await expect(page.getByRole("switch", { name: "This workflow is on" })).toHaveAttribute("aria-checked", "false");
  await side.getByLabel("Whether it").selectOption({ index: 0 }); const value = side.getByLabel(/^This( number)?$/); if ((await value.evaluate((one) => one.tagName)) === "SELECT") await value.selectOption({ index: 1 }); else await value.fill("1");
  await blocks.getByRole("button", { name: "Write a note" }).click(); await side.getByLabel("Note").fill("Look at {order}"); await page.getByRole("button", { name: "Try it", exact: true }).click(); await expect(side.getByRole("listitem").first()).toBeVisible();
  await page.getByRole("switch", { name: "This workflow is on" }).click(); await expect(page.getByText("Saved, and it is on.")).toBeVisible(); await page.goto("/app/flows"); await expect(page.getByRole("switch", { name: "Large orders: on or off" })).toHaveAttribute("aria-checked", "true");
});

test("search, guide and the new pages", async ({ page }) => {
  await demo(page); await page.keyboard.press("Control+k"); const search = page.getByRole("combobox", { name: "Search everything" }); await search.fill("vera"); await expect(page.getByRole("option", { name: /Vera wrap dress.*free/ })).toBeVisible(); await page.keyboard.press("Enter"); await expect(page).toHaveURL(/products\//);
  await page.keyboard.press("Control+k"); await search.fill("show me"); await page.keyboard.press("Enter"); const guide = page.getByRole("complementary", { name: "Guide" }); for (let step = 0; step < 4; step++) await guide.getByRole("button", { name: "Next" }).click(); await guide.getByRole("button", { name: "Done" }).click(); await expect(guide).toBeHidden();
  const [flow] = await read<{ id: string }[]>(page, "flows");
  for (const [name, path] of [["chats", "/app/chats"], ["rules", "/app/chats?view=agent"], ["flows", "/app/flows"], ["flow", `/app/flows/${flow!.id}`]]) for (const width of [1360, 390]) {
    await page.setViewportSize({ width, height: 860 }); await page.goto(path!, { waitUntil: "networkidle" }); const { violations } = await new AxeBuilder({ page }).analyze();
    expect.soft(violations.map(({ id, nodes }) => `${name} ${width}: ${id} ${nodes[0]?.html}`)).toEqual([]); expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${name} is wider than ${width}`).toBeLessThanOrEqual(0);
  }
});

test("one order goes its way, also when the other programs aren’t connected", async ({ page }) => {
  test.setTimeout(90_000); await page.goto("/"); await page.getByRole("button", { name: "Start an order" }).click(); await expect(page.getByRole("heading", { name: "One order, four programs" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Write it for me" }).click(); await expect(page.getByText("everything is reserved.")).toBeVisible({ timeout: 40_000 }); await expect(page.getByText("It is done")).toBeVisible({ timeout: 40_000 });
  await expect(page.getByLabel("Messages of this chat").getByText(/is on its way/)).toBeVisible({ timeout: 15_000 }); const { violations } = await new AxeBuilder({ page }).analyze(); expect(violations.map(({ id, nodes }) => `${id} ${nodes[0]?.html}`)).toEqual([]);
});
