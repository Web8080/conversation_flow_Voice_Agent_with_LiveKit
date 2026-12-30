// Browser click-through. Needs playwright-core and a Chromium binary.
// Run: npm i -D playwright-core && npm run serve (in another shell)
//      CHROME_PATH=/path/to/chrome node tests/e2e.mjs
// Screenshots land in screenshots/.
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";

const BASE = process.env.BASE_URL || "http://127.0.0.1:8765";
const executablePath = process.env.CHROME_PATH || undefined;
mkdirSync(new URL("../screenshots", import.meta.url), { recursive: true });
const shot = (name) => new URL("../screenshots/" + name, import.meta.url).pathname;

let failures = 0;
function check(label, cond) {
  console.log((cond ? "PASS " : "FAIL ") + label);
  if (!cond) failures++;
}

const browser = await chromium.launch({ executablePath, args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });

await page.goto(BASE, { waitUntil: "networkidle" });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: "networkidle" });

check("calls view visible with live call", await page.locator("#callTitle").isVisible());
check("sidebar sections present", (await page.locator("[data-nav]").count()) === 6);
check("online receptionist label", (await page.locator(".side-foot").innerText()).includes("AI Receptionist"));
check("waveform bars rendered", (await page.locator("#waveform span").count()) === 56);
check("slots rendered", (await page.locator("#slotGrid .slot").count()) >= 4);
await page.screenshot({ path: shot("calls.png"), fullPage: true });

async function say(text) {
  await page.fill("#messageInput", text);
  await page.click("#sendBtn");
  await page.waitForTimeout(650);
  return page.locator("#transcript").innerText();
}
let t = await say("What are your opening hours?");
check("agent answers hours", t.includes("Monday to Friday"));
t = await say("How much is a consultation?");
check("agent answers price", t.includes("45 pounds"));

// Book a free slot tomorrow. Pick the first enabled slot in the grid.
const slotTime = await page.evaluate(() => {
  const b = [...document.querySelectorAll("#slotGrid .slot")].find((x) => !x.disabled);
  return b ? b.textContent.trim() : null;
});
check("a free slot exists tomorrow", Boolean(slotTime));
await page.locator("#slotGrid .slot:not([disabled])").first().click();
await page.waitForTimeout(400);
t = await page.locator("#transcript").innerText();
check("slot click asks for name", t.includes("full name"));
t = await say("My name is Alex Morgan, phone (415) 555-0199, email alex.morgan@example.com");
check("confirmation summary shown", t.includes("Please confirm"));
check("nothing booked before confirm", !(await page.locator("#slotGrid").innerText()).includes("Just booked"));
t = await say("yes");
check("booking confirmed in transcript", t.includes("Booked."));
check("slot marked just booked", (await page.locator("#slotGrid").innerText()).includes("Just booked"));
const contactCard = await page.locator("#contactCard").innerText();
check("contact card auto-populated", contactCard.includes("Alex Morgan") && contactCard.includes("alex.morgan@example.com"));
await page.screenshot({ path: shot("booked.png"), fullPage: true });

// Persistence across reload
await page.reload({ waitUntil: "networkidle" });
await page.click("[data-nav='contacts']");
await page.waitForTimeout(300);
check("contact persists after reload", (await page.locator("#contactList").innerText()).includes("Alex Morgan"));
await page.fill("#contactSearch", "alex.morgan");
await page.waitForTimeout(300);
check("contact search filters", (await page.locator("#contactList .row").count()) === 1);
await page.fill("#contactSearch", "");
await page.screenshot({ path: shot("contacts.png"), fullPage: true });

await page.click("[data-nav='dashboard']");
await page.waitForTimeout(300);
check("dashboard metrics", (await page.locator("#metrics .metric").count()) === 4);
check("dashboard shows booking", (await page.locator("#upcomingList").innerText()).includes("Alex Morgan"));
await page.screenshot({ path: shot("dashboard.png"), fullPage: true });

await page.click("[data-nav='calendar']");
await page.waitForTimeout(300);
check("calendar shows booking", (await page.locator("#calendarList").innerText()).includes("Alex Morgan"));
await page.screenshot({ path: shot("calendar.png"), fullPage: true });

await page.click("[data-nav='analytics']");
await page.waitForTimeout(300);
check("analytics charts render", (await page.locator("#callsChart .bar-row").count()) === 7);
await page.screenshot({ path: shot("analytics.png"), fullPage: true });

await page.click("[data-nav='settings']");
await page.waitForTimeout(300);
check("settings shows LiveKit optional note", (await page.locator("[data-view='settings']").innerText()).includes("LiveKit (optional)"));
await page.screenshot({ path: shot("settings.png"), fullPage: true });

// Call controls
await page.click("[data-nav='calls']");
await page.click("#muteBtn");
check("mute toggles", (await page.locator("#muteBtn").getAttribute("aria-pressed")) === "true");
await page.click("#keypadBtn");
check("keypad opens", await page.locator("#keypad").isVisible());
await page.click("#holdBtn");
check("hold toggles", (await page.locator("#callBadge").innerText()).includes("HOLD"));
await page.click("#holdBtn");
await page.click("#endBtn");
check("end call", (await page.locator("#callBadge").innerText()).includes("ENDED"));
await page.click("#endBtn");
check("new call restarts", (await page.locator("#callBadge").innerText()).includes("LIVE"));

// Mobile
const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
await mobile.goto(BASE, { waitUntil: "networkidle" });
check("mobile calls view", await mobile.locator("#callTitle").isVisible());
const overflow = await mobile.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
check("mobile no horizontal overflow", !overflow);
await mobile.screenshot({ path: shot("mobile.png"), fullPage: true });

check("no page errors", errors.length === 0);
if (errors.length) console.log(errors.join("\n"));
await browser.close();
console.log(failures ? `${failures} FAILURES` : "ALL E2E CHECKS PASSED");
process.exit(failures ? 1 : 0);
