import "dotenv/config";
import { createHmac, randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { prisma } from "../lib/prisma";

const brave = "C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe";
const port = 9333;
const routes = process.argv.includes("--calendar-only")
  ? ["/calendar"]
  : ["/", "/calendar", "/attendance", "/attendance/planner", "/gpa-cgpa", "/assignments", "/settings"];
const viewports = [
  { name: "small-phone", width: 360, height: 800 },
  { name: "phone-375", width: 375, height: 812 },
  { name: "phone", width: 390, height: 844 },
  { name: "large-phone", width: 412, height: 915 },
  { name: "desktop-1280", width: 1280, height: 720 },
  { name: "desktop", width: 1440, height: 900 },
  { name: "desktop-1920", width: 1920, height: 1080 },
];

async function waitForBrowser() {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" });
      if (response.ok) return response.json() as Promise<{ webSocketDebuggerUrl: string }>;
    } catch { /* browser is still starting */ }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error("Headless browser did not start.");
}

async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const secret = process.env.AUTH_SECRET;
  if (!email || !secret) throw new Error("Viewport test environment is incomplete.");
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (!user) throw new Error("Viewport test user is missing.");

  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHmac("sha256", secret).update(token).digest("hex");
  await prisma.session.create({ data: { userId: user.id, tokenHash, expiresAt: new Date(Date.now() + 180_000) } });
  const browserData = await mkdtemp(join(tmpdir(), "vbottom-phase7-"));
  const browser = spawn(brave, ["--headless=new", "--disable-gpu", "--no-first-run", `--remote-debugging-port=${port}`, `--user-data-dir=${browserData}`, "about:blank"], { stdio: "ignore" });

  try {
    const target = await waitForBrowser();
    const socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise<void>((resolve, reject) => { socket.onopen = () => resolve(); socket.onerror = () => reject(new Error("Browser connection failed.")); });
    let requestId = 0;
    const pending = new Map<number, (value: unknown) => void>();
    const events: Array<{ method: string; resolve(): void }> = [];
    socket.onmessage = event => {
      const message = JSON.parse(String(event.data)) as { id?: number; method?: string; result?: unknown; error?: unknown };
      if (message.id && pending.has(message.id)) { pending.get(message.id)!(message.error ?? message.result); pending.delete(message.id); }
      if (message.method) { const waiter = events.find(item => item.method === message.method); if (waiter) { events.splice(events.indexOf(waiter), 1); waiter.resolve(); } }
    };
    const send = (method: string, params: Record<string, unknown> = {}) => new Promise<unknown>(resolve => { requestId += 1; pending.set(requestId, resolve); socket.send(JSON.stringify({ id: requestId, method, params })); });
    const waitEvent = (method: string) => new Promise<void>(resolve => events.push({ method, resolve }));
    await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable");
    await send("Network.setCookie", { name: "vbottom_session", value: token, url: "http://localhost:3000", httpOnly: true, sameSite: "Lax" });

    const results: Array<{ viewport: string; route: string; width?: number; horizontalOverflow?: boolean; mobileNavVisible?: boolean; desktopNavVisible?: boolean; smallTargets?: unknown[]; moreSheetOpened?: boolean }> = [];
    for (const viewport of viewports) {
      await send("Emulation.setDeviceMetricsOverride", { width: viewport.width, height: viewport.height, deviceScaleFactor: 1, mobile: viewport.width < 768 });
      for (const route of routes) {
        const loaded = waitEvent("Page.loadEventFired");
        await send("Page.navigate", { url: `http://localhost:3000${route}` });
        await loaded;
        await new Promise(resolve => setTimeout(resolve, 500));
        const response = await send("Runtime.evaluate", { returnByValue: true, expression: `(() => {
          const visible = element => { const rect = element.getBoundingClientRect(); const style = getComputedStyle(element); return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none'; };
          const smallTargets = [...document.querySelectorAll('main button, main a, nav button, nav a')].filter(visible).map(element => { const rect = element.getBoundingClientRect(); return { text: (element.textContent || element.getAttribute('aria-label') || '').trim().slice(0, 40), width: Math.round(rect.width), height: Math.round(rect.height) }; }).filter(item => item.width < 44 || item.height < 44);
          const mobileNav = document.querySelector('nav[aria-label="Mobile navigation"]');
          const desktopNav = document.querySelector('nav[aria-label="Main navigation"]');
          const navigation = performance.getEntriesByType('navigation')[0];
          return { title: document.title, width: innerWidth, scrollWidth: document.documentElement.scrollWidth, horizontalOverflow: document.documentElement.scrollWidth > innerWidth + 1, mobileNavVisible: Boolean(mobileNav && visible(mobileNav)), desktopNavVisible: Boolean(desktopNav && visible(desktopNav)), mobileLabels: mobileNav && visible(mobileNav) ? [...mobileNav.querySelectorAll('span')].map(item => item.textContent) : [], smallTargets: smallTargets.slice(0, 12), browserTiming: navigation ? { responseMs: Math.round(navigation.responseEnd - navigation.requestStart), interactiveAfterResponseMs: Math.round(navigation.domInteractive - navigation.responseEnd), loadAfterResponseMs: Math.round(navigation.loadEventEnd - navigation.responseEnd) } : null };
        })()` }) as { result?: { value?: unknown } };
        let moreSheetOpened: boolean | undefined;
        if (viewport.width < 768) {
          await send("Runtime.evaluate", { expression: `(() => { const button = [...document.querySelectorAll('nav[aria-label="Mobile navigation"] button')].find(item => item.textContent?.trim() === 'More'); if (!button) return false; button.click(); return true; })()` });
          await new Promise(resolve => setTimeout(resolve, 100));
          const sheet = await send("Runtime.evaluate", { returnByValue: true, expression: "Boolean(document.querySelector('[role=dialog][aria-modal=true]'))" }) as { result?: { value?: boolean } };
          moreSheetOpened = sheet.result?.value;
        }
        results.push({ viewport: viewport.name, route, ...(response.result?.value as object), moreSheetOpened });
      }
    }
    socket.close();
    const failures = results.filter(result => result.horizontalOverflow || (result.smallTargets?.length ?? 0) > 0 || ((result.width ?? 0) < 768 ? !result.mobileNavVisible || !result.moreSheetOpened : !result.desktopNavVisible));
    if (failures.length) {
      const details = failures.map((result) => `${result.viewport}${result.route}: ${result.horizontalOverflow ? "overflow" : (result.smallTargets?.length ?? 0) > 0 ? `undersized ${JSON.stringify(result.smallTargets)}` : (result.width ?? 0) < 768 ? "mobile navigation/More sheet" : "desktop navigation"}`).join(", ");
      throw new Error(`Responsive inspection failed for ${failures.length} viewport-route combinations (${details}).`);
    }
    process.stdout.write(`Responsive inspection: OK (${results.length} viewport-route combinations, 0 overflow, 0 undersized controls, mobile More sheet verified)\n`);
  } finally {
    browser.kill();
    await prisma.session.deleteMany({ where: { tokenHash } });
    await rm(browserData, { recursive: true, force: true });
  }
}

main().catch(error => { process.stderr.write(`${error instanceof Error ? error.message : "Viewport inspection failed."}\n`); process.exitCode = 1; }).finally(() => prisma.$disconnect());
