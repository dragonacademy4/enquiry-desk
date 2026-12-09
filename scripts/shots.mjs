// Visual QA: drives the live demo page in headless Chromium and saves screenshots. Usage: node scripts/shots.mjs <url> <playwright-core path>
const [, , URL_ = "https://zyrelyx-enquiry-desk.impactlayer.workers.dev", PW = "playwright-core"] = process.argv;
const { chromium } = await import(PW);
const b = await chromium.launch();
const out = [];
for (const [name, w, h] of [["desktop", 1440, 900], ["mobile", 390, 844]]) {
  const p = await (await b.newContext({ viewport: { width: w, height: h } })).newPage();
  const errs = [];
  p.on("console", (m) => m.type() === "error" && errs.push(m.text()));
  p.on("pageerror", (e) => errs.push(String(e)));
  await p.goto(URL_);
  await p.screenshot({ path: `shots/${name}-1-empty.png`, fullPage: true });
  await p.click("text=Quote + booking");
  await p.click("#run");
  await p.waitForSelector("#draft", { timeout: 120000 });
  await p.screenshot({ path: `shots/${name}-2-result.png`, fullPage: true });
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  await p.click("text=Approve and send");
  await p.waitForSelector("text=Approved by you", { timeout: 20000 });
  await p.screenshot({ path: `shots/${name}-3-approved.png`, fullPage: true });
  out.push({ name, overflow, consoleErrors: errs });
}
console.log(JSON.stringify(out));
await b.close();
