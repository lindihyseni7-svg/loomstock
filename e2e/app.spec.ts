import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

test.beforeEach(async ({ page }) => { page.on("pageerror", (error) => { throw error; }); await page.addInitScript(() => localStorage.setItem("loomstock-guide", "seen")); });
async function demo(page: Page) { await page.goto("/"); await page.getByRole("button", { name: "Open the demo shop" }).first().click(); await expect(page.getByRole("heading", { name: "Inbox", level: 1 })).toBeVisible({ timeout: 20_000 }); }
const read = async <T>(page: Page, path: string) => (await (await page.request.get(`/api/${path}`)).json()) as T;
type Product = { id: string; name: string; variants: { color: string; size: string; onHand: number; reserved: number }[] };
const stock = async (page: Page, name: string, size: string) => { const { onHand, reserved } = (await read<Product[]>(page, "products")).find((one) => one.name === name)!.variants.find((one) => one.size === size)!; return [onHand, reserved]; };
const sound = async (page: Page, name: string) => {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect.soft(violations.map(({ id, nodes }) => `${name}: ${id} ${nodes[0]?.html}`)).toEqual([]);
  expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${name} is wider than the screen`).toBeLessThanOrEqual(0);
};
async function paste(page: Page, from: string, text: string) {
  await page.goto("/app"); await page.getByRole("button", { name: "Paste a message" }).first().click(); const dialog = page.getByRole("dialog");
  await dialog.getByLabel("From").fill(from); await dialog.getByLabel("What they wrote").fill(text); await dialog.getByRole("button", { name: "Read it" }).click(); await expect(dialog).toBeHidden();
}

test("the start page reads a message and lays dresses on fabric", async ({ page }) => {
  await page.goto("/"); await expect(page.getByText("Luna dress, e kuqe, M është shitur e gjitha")).toBeVisible();
  await page.getByLabel(/Write like a customer/).fill("Hallo, ich möchte 2 Mira Hemden in weiß Größe L bestellen"); await expect(page.getByText("2 × Mira shirt", { exact: true })).toBeVisible(); await expect(page.getByText(/70\.50 €/)).toBeVisible();
  const status = page.locator("#cutting").getByRole("status"), meters = async () => Number.parseFloat(await status.innerText()); await expect(status).toContainText("saved"); await expect(status).not.toContainText("Still searching", { timeout: 20_000 }); const before = await meters();
  await page.getByRole("button", { name: "One XL more" }).click(); await expect.poll(meters, { timeout: 20_000 }).toBeGreaterThan(before);
});

test("a new shop: from the fabric to the parcel that came back", async ({ page }) => {
  test.setTimeout(90_000); const mark = Date.now().toString(36); await page.goto("/register");
  await page.getByLabel("Your name").fill("Test Person"); await page.getByLabel("Shop").fill("Test Atelier"); await page.getByLabel("E-mail").fill(`e2e-${mark}@example.com`); await page.getByLabel("Password").fill("short"); await page.getByRole("button", { name: "Create it" }).click();
  await expect(page.getByLabel("Password")).toHaveAttribute("aria-invalid", "true"); await page.getByLabel("Password").fill("a long password"); await page.getByRole("button", { name: "Create it" }).click(); await expect(page).toHaveURL(/\/app$/);

  await page.goto("/app/cutting?view=fabrics"); await page.getByRole("button", { name: "New fabric" }).first().click(); let dialog = page.getByRole("dialog");
  await dialog.getByLabel("Name").fill("Test crepe"); await dialog.getByLabel("Colour").selectOption({ label: "Red" }); await dialog.getByLabel("Width in cm").fill("150"); await dialog.getByLabel("Price for a metre").fill("6"); await dialog.getByRole("button", { name: "Save" }).click(); await expect(page.getByRole("heading", { name: "Test crepe, red" })).toBeVisible();
  await page.getByRole("button", { name: "Add a roll" }).click(); dialog = page.getByRole("dialog"); await dialog.getByLabel("Number of the roll").fill("T-1"); await dialog.getByLabel("Metres").fill("20"); await dialog.getByRole("button", { name: "Save" }).click(); await expect(page.getByText("20.00 m")).toBeVisible();

  await page.goto("/app/products/new"); await page.getByLabel("Name", { exact: true }).fill("Bora dress"); await page.getByLabel("Price in €").fill("40"); await page.getByLabel("Other words for it").fill("fustan"); await page.getByRole("button", { name: "Red", exact: true }).click();
  await page.getByLabel("Fabric for red").selectOption({ label: "Test crepe, red" }); await page.getByRole("button", { name: "Save" }).click(); await expect(page.getByRole("heading", { name: "Bora dress" })).toBeVisible();
  await page.getByRole("button", { name: "Count the shelf" }).click(); dialog = page.getByRole("dialog"); await dialog.getByLabel("Red, M").fill("1"); await dialog.getByLabel("Why").fill("First count"); await dialog.getByRole("button", { name: "Save the count" }).click(); await expect(page.getByText("First count")).toBeVisible();
  expect(await stock(page, "Bora dress", "M")).toEqual([1, 0]);

  await paste(page, "ana.test", "Pershendetje dua fustanin Bora te kuq M. Ana Testi, 044 111 222, Prizren, rruga Test 5"); await expect(page.getByLabel("Text of the answer")).toHaveValue(/Bora dress, e kuqe, M/);
  await page.getByRole("button", { name: "Write the order" }).click(); await expect(page.getByText("is written and everything is reserved")).toBeVisible(); expect(await stock(page, "Bora dress", "M")).toEqual([1, 1]);
  await paste(page, "bea.test", "edhe un e dua Bora e kuqe M, Bea Testi, 044 333 444, Peja, rruga Test 6"); await page.getByRole("button", { name: "Write it, sew the rest" }).click(); await expect(page.getByText("waits until the rest is sewn")).toBeVisible(); expect(await stock(page, "Bora dress", "M")).toEqual([1, 1]);

  await page.goto("/app/cutting"); await expect(page.getByLabel("Cut Bora dress M")).toHaveValue(/[1-9]/); await expect(page.getByText("Nothing shorter was found")).toBeVisible({ timeout: 20_000 }); await page.getByRole("button", { name: "Plan this cut" }).click();
  await expect(page.getByRole("heading", { name: "Cut 1" })).toBeVisible(); await page.getByRole("button", { name: "It is cut" }).click(); await expect(page.getByText("The fabric was taken from the roll.")).toBeVisible(); await page.getByRole("button", { name: /^It is sewn/ }).click(); await expect(page.getByText(/The clothes are on the shelf\. 1 order/)).toBeVisible(); expect((await stock(page, "Bora dress", "M"))[1]).toBe(2);

  const { rows } = await read<{ rows: { id: string; number: number; customer: string }[] }>(page, "orders"); await page.goto(`/app/orders/${rows.find(({ customer }) => customer === "Ana Testi")!.id}`); const [before] = await stock(page, "Bora dress", "M");
  await page.getByRole("button", { name: "Packed", exact: true }).click(); await page.getByRole("button", { name: "Give to the courier" }).click(); dialog = page.getByRole("dialog"); await dialog.getByLabel("Tracking number").fill("TRACK-1"); await dialog.getByRole("button", { name: "Give to the courier" }).click(); await expect(page.getByText("gave it to the courier")).toBeVisible(); expect(await stock(page, "Bora dress", "M")).toEqual([before! - 1, 1]);
  await page.getByRole("button", { name: "It arrived" }).click(); await page.getByRole("button", { name: "It came back" }).click(); dialog = page.getByRole("dialog"); await dialog.getByLabel("Why").selectOption({ label: "Too small" }); await dialog.getByRole("button", { name: "Take it back" }).click(); await expect(page.getByText("Came back: too small")).toBeVisible(); expect(await stock(page, "Bora dress", "M")).toEqual([before!, 1]);
  await page.goto("/app/activity"); await expect(page.getByText("All of them agree with the stock")).toBeVisible();
});

test("the courier paid too little for one parcel", async ({ page }) => {
  await demo(page); await page.goto("/app/money"); const download = page.waitForEvent("download"); await page.getByRole("button", { name: "An example for trying it" }).click(); const file = await (await download).path();
  await page.locator("input[type=file]").setInputFiles({ name: "courier.csv", mimeType: "text/csv", buffer: readFileSync(file) }); await expect(page.getByText(/missing/).first()).toBeVisible(); const open = await page.getByLabel("Open parcels").getByRole("listitem").count();
  await page.getByRole("button", { name: /^Write down/ }).click(); await expect(page.getByRole("button", { name: /^Write down/ })).toBeHidden(); await expect.poll(() => page.getByLabel("Open parcels").getByRole("listitem").count()).toBeLessThan(open);
});

test("many orders at once, search and export", async ({ page }) => {
  await demo(page); await page.goto("/app/orders?status=CONFIRMED"); const boxes = page.getByRole("checkbox", { name: /^Choose order/ }); await expect(boxes.first()).toBeVisible(); await boxes.nth(0).check(); await boxes.nth(1).check(); await page.getByRole("button", { name: /\(2\)$/ }).click(); await expect(page.getByText(/2 orders/)).toBeVisible();
  const download = page.waitForEvent("download"); await page.getByRole("button", { name: "Excel" }).click(); expect((await download).suggestedFilename()).toMatch(/\.xlsx$/);
  await page.getByRole("searchbox").fill("nobody at all"); await page.keyboard.press("Enter"); await expect(page.getByText("No orders here")).toBeVisible();
});

test("the colours of a photo are found in the browser", async ({ page }) => {
  await demo(page); await page.goto("/app/products/new"); await page.getByLabel("Name", { exact: true }).fill("Photo dress");
  const picture = await page.evaluate(() => { const canvas = document.createElement("canvas"); canvas.width = canvas.height = 200; const pen = canvas.getContext("2d")!; pen.fillStyle = "#f3f3f3"; pen.fillRect(0, 0, 200, 200); pen.fillStyle = "#c0202f"; pen.fillRect(50, 30, 100, 140); return canvas.toDataURL("image/png").split(",")[1]!; });
  await page.locator("input[type=file]").setInputFiles({ name: "dress.png", mimeType: "image/png", buffer: Buffer.from(picture, "base64") }); await expect(page.getByRole("button", { name: "Add", exact: true }).first()).toBeVisible(); await expect(page.getByText(/Red/).first()).toBeVisible();
});

test("every page is accessible and fits on a phone", async ({ page }) => {
  test.setTimeout(110_000); await demo(page); const vera = (await read<Product[]>(page, "products")).find(({ name }) => name.startsWith("Vera"))!, [order] = (await read<{ rows: { id: string }[] }>(page, "orders?status=DRAFT")).rows, [cut] = await read<{ id: string }[]>(page, "cuts"), message = (await read<{ rows: { id: string }[] }>(page, "messages")).rows[1]!;
  const paths = [`?message=${message.id}`, "/orders", "/orders/new", `/orders/${order!.id}`, "/products", "/products/new", `/products/${vera.id}`, `/products/${vera.id}/edit`, "/cutting", "/cutting?view=cuts", "/cutting?view=fabrics", `/cutting/${cut!.id}`, "/money", "/customers", "/reports", "/activity", "/settings"];
  for (const width of [1360, 390]) { await page.setViewportSize({ width, height: 844 }); for (const path of paths) { await page.goto(`/app${path}`); await expect(page.locator("[aria-busy=true]")).toHaveCount(0); await expect(page.getByRole("heading", { level: 1 })).toBeVisible(); await sound(page, `${path} ${width}`); } }
  await page.getByRole("button", { name: "More" }).click(); await expect(page.getByRole("link", { name: "Reports" })).toBeVisible();
});
test("the public pages are accessible, and the app is closed", async ({ page }) => {
  for (const path of ["/", "/login", "/register", "/forgot", "/nothing-here"]) { await page.goto(path); await sound(page, path); }
  await page.setViewportSize({ width: 390, height: 844 }); await page.goto("/"); await sound(page, "/ on a phone");
  await page.goto("/app/orders"); await expect(page).toHaveURL(/\/login/); expect((await page.request.get("/api/orders")).status()).toBe(401); expect((await page.request.post("/api/orders", { data: {} })).status()).toBe(401);
});
