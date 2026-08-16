import "dotenv/config";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";

const browserPath = "C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe";
const debugPort = 9334;

async function waitForBrowser() {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${debugPort}/json/new?about:blank`, { method: "PUT" });
      if (response.ok) return response.json() as Promise<{ webSocketDebuggerUrl: string }>;
    } catch { /* browser is starting */ }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("Headless browser did not start.");
}

async function main() {
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) throw new Error("Authentication smoke-test credentials are not configured.");
  const headersResponse = await fetch("http://localhost:3000/login", { redirect: "manual" });
  for (const name of ["content-security-policy", "x-content-type-options", "referrer-policy", "permissions-policy", "strict-transport-security", "x-frame-options"]) {
    if (!headersResponse.headers.get(name)) throw new Error("A required production security header is missing.");
  }
  const protectedResponse = await fetch("http://localhost:3000/settings", { redirect: "manual" });
  if (![302, 303, 307, 308].includes(protectedResponse.status) || !protectedResponse.headers.get("location")?.startsWith("/login")) throw new Error("Unauthenticated route protection failed.");
  const browserData = await mkdtemp(join(tmpdir(), "vbottom-phase8-auth-"));
  const browser = spawn(browserPath, ["--headless=new", "--disable-gpu", "--no-first-run", `--remote-debugging-port=${debugPort}`, `--user-data-dir=${browserData}`, "about:blank"], { stdio: "ignore" });
  try {
    const target = await waitForBrowser();
    const socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise<void>((resolve, reject) => { socket.onopen = () => resolve(); socket.onerror = () => reject(new Error("Browser connection failed.")); });
    let id = 0;
    const pending = new Map<number, (value: unknown) => void>();
    socket.onmessage = (event) => {
      const message = JSON.parse(String(event.data)) as { id?: number; result?: unknown; error?: unknown };
      if (message.id && pending.has(message.id)) {
        pending.get(message.id)!(message.error ?? message.result);
        pending.delete(message.id);
      }
    };
    const send = (method: string, params: Record<string, unknown> = {}) => new Promise<unknown>((resolve) => {
      id += 1;
      pending.set(id, resolve);
      socket.send(JSON.stringify({ id, method, params }));
    });
    const evaluate = async (expression: string) => {
      const response = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }) as { result?: { value?: unknown } };
      return response.result?.value;
    };
    const waitUntil = async (condition: string) => {
      for (let attempt = 0; attempt < 100; attempt += 1) {
        if (await evaluate(condition)) return;
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      throw new Error("Browser authentication state did not settle.");
    };
    await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable");
    await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await send("Page.navigate", { url: "http://localhost:3000/login" });
    await waitUntil("document.readyState === 'complete' && Boolean(document.querySelector('form'))");
    const loginLayout = await evaluate(`(() => { const visible = element => { const rect = element.getBoundingClientRect(); const style = getComputedStyle(element); return rect.width > 0 && rect.height > 0 && style.display !== 'none'; }; const small = [...document.querySelectorAll('input, button, a')].filter(visible).some(element => { const rect = element.getBoundingClientRect(); return rect.width < 44 || rect.height < 44; }); return { overflow: document.documentElement.scrollWidth > innerWidth + 1, small }; })()` ) as { overflow?: boolean; small?: boolean };
    if (loginLayout?.overflow || loginLayout?.small) throw new Error("Mobile login layout failed its responsive checks.");
    await evaluate(`(() => {
      const emailInput = document.querySelector('input[name="email"]');
      const passwordInput = document.querySelector('input[name="password"]');
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(emailInput, ${JSON.stringify(email)}); emailInput.dispatchEvent(new Event('input', { bubbles: true }));
      setter.call(passwordInput, ${JSON.stringify(password)}); passwordInput.dispatchEvent(new Event('input', { bubbles: true }));
      emailInput.form.requestSubmit();
      return true;
    })()`);
    await waitUntil("location.pathname === '/' && document.body.textContent.includes('Dashboard')");
    const cookies = await send("Network.getCookies", { urls: ["http://localhost:3000"] });
    assertSessionCookie(cookies);
    await send("Page.navigate", { url: "http://localhost:3000/settings" });
    await waitUntil("location.pathname === '/settings'");
    await evaluate(`(() => { const button = document.querySelector('button[aria-label="Sign out"]'); if (!button) return false; button.click(); return true; })()`);
    await waitUntil("location.pathname === '/login'");
    const afterLogout = await send("Network.getCookies", { urls: ["http://localhost:3000"] });
    if (JSON.stringify(afterLogout).includes("vbottom_session")) throw new Error("Logout did not clear the session cookie.");
    await send("Page.navigate", { url: "http://localhost:3000/settings" });
    await waitUntil("location.pathname === '/login'");
    socket.close();
    process.stdout.write("Authentication browser flow: OK (login, protected route, logout, redirect)\n");
  } finally {
    browser.kill();
    await new Promise((resolve) => setTimeout(resolve, 250));
    await rm(browserData, { recursive: true, force: true }).catch(() => undefined);
  }
}

function assertSessionCookie(response: unknown) {
  const serialized = JSON.stringify(response);
  if (!serialized.includes("vbottom_session") || !serialized.includes('"httpOnly":true') || !serialized.includes('"secure":true') || !serialized.includes('"sameSite":"Lax"')) throw new Error("Secure session cookie was not established.");
}

main().catch(() => {
  process.stderr.write("Authentication browser flow: FAILED\n");
  process.exitCode = 1;
});
