import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DirectVtopAuthClient } from "../auth";
import { CookieJar, VtopHttpClient } from "../client";

const loginHtml = readFileSync(new URL("../../../../../test/fixtures/vtop-login.sanitized.html", import.meta.url), "utf8");
const setupHtml = '<form id="stdForm"><input name="_csrf" value="setup-csrf"></form>';
const dashboardHtml = '<input id="authorizedID" value="25BCE1225"><input name="_csrf" value="dashboard-csrf"><select name="semesterSubId"><option value="CH20262701" selected>Current</option></select>';
const dashboardWithoutSemesterHtml = '<input id="authorizedID" value="25BCE1225"><input name="_csrf" value="dashboard-csrf">';
const semesterHtml = '<select name="semesterSubId"><option value="CH20262701">Fall Semester 2026-27</option><option value="CH20252605">Winter Semester 2025-26</option></select>';
const options = { baseUrl: "https://vtop.example/" };
const credentials = { username: "25BCE1225", password: "ephemeral-password" };

function html(body: string, init: ResponseInit = {}) {
  return new Response(body, { ...init, headers: { "content-type": "text/html;charset=UTF-8", ...init.headers } });
}

describe("direct VTOP authentication HTTP flow", () => {
  beforeEach(() => { process.env.VTOP_AUTH_TIMEOUT_MS = "1000"; });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); delete process.env.VTOP_AUTH_TIMEOUT_MS; });

  it("requests setup, submits the setup CSRF, and returns only the manual CAPTCHA challenge", async () => {
    const requests: { path: string; method: string; body: string }[] = [];
    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const path = new URL(String(input)).pathname;
      requests.push({ path, method: init?.method ?? "GET", body: String(init?.body ?? "") });
      if (path === "/vtop/prelogin/setup" && init?.method === "GET") return html(setupHtml, { headers: { "set-cookie": "SERVERID=server-a; Path=/, cookiesession1=browser-a; Path=/" } });
      if (path === "/vtop/prelogin/setup") return html("setup complete");
      return html(loginHtml);
    });
    const result = await new DirectVtopAuthClient({ ...options, fetch: fetchMock }).beginLogin(credentials);
    expect(requests.map(request => `${request.method}:${request.path}`)).toEqual([
      "GET:/vtop/prelogin/setup", "POST:/vtop/prelogin/setup", "GET:/vtop/login",
    ]);
    expect(requests[1].body).toContain("_csrf=setup-csrf");
    expect(requests[1].body).toContain("flag=VTOP");
    expect(result.captchaImage).toMatch(/^data:image\/jpeg;base64,/);
    expect(result.secrets).toMatchObject({ username: credentials.username, password: credentials.password, csrf: "sanitized-login-csrf" });
  });

  it("submits the user-entered CAPTCHA and extracts the post-login session, CSRF, authorized ID, and observed semester", async () => {
    const calls: RequestInit[] = [];
    const fetchMock = vi.fn<typeof fetch>(async (_input, init) => {
      calls.push(init ?? {});
      if (calls.length === 1) return new Response(null, { status: 302, headers: { location: "/vtop/open/page", "set-cookie": "JSESSIONID=session-a; Path=/; HttpOnly" } });
      return html(dashboardHtml);
    });
    const result = await new DirectVtopAuthClient({ ...options, fetch: fetchMock }).completeLogin({
      ...credentials, cookies: "SERVERID=server-a; cookiesession1=browser-a", csrf: "login-csrf",
    }, "ABC123");
    expect(String(calls[0].body)).toContain("captchaStr=ABC123");
    expect(result).toEqual({ authorizedId: "25BCE1225", csrf: "dashboard-csrf", semesterId: "CH20262701", cookies: "SERVERID=server-a; cookiesession1=browser-a; JSESSIONID=session-a" });
    expect(JSON.stringify(result)).not.toContain(credentials.password);
  });

  it("discovers and probes VTOP semester options when login does not embed a semester", async () => {
    const paths: string[] = [];
    const fetchMock = vi.fn<typeof fetch>(async input => {
      const path = new URL(String(input)).pathname;
      paths.push(path);
      if (paths.length === 1) return html(dashboardWithoutSemesterHtml, { headers: { "set-cookie": "JSESSIONID=session-a; Path=/; HttpOnly" } });
      if (path.endsWith("StudentTimeTableChn")) return html(semesterHtml);
      return html('<table class="table"><tbody><tr><td>1</td><td>x</td><td>CSE3012 Artificial Intelligence</td><td>4 0 0 0 4</td><td>PC</td><td>x</td><td>CLASS-1</td><td>A1 - SJT 418</td><td>Faculty</td></tr></tbody></table>');
    });
    const result = await new DirectVtopAuthClient({ ...options, fetch: fetchMock }).completeLogin({
      ...credentials, cookies: "SERVERID=server-a; cookiesession1=browser-a", csrf: "login-csrf",
    }, "ABC123");
    expect(paths).toEqual(["/vtop/login", "/vtop/academics/common/StudentTimeTableChn", "/vtop/processViewTimeTable"]);
    expect(result.semesterId).toBe("CH20262701");
  });

  it("verifies a stored session through the authenticated student profile endpoint", async () => {
    const requests: { path: string; body: string }[] = [];
    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      requests.push({ path: new URL(String(input)).pathname, body: String(init?.body ?? "") });
      return html("<h2>Student Profile</h2><table><tr><th>Programme</th><td>Sanitized</td></tr></table>");
    });
    await expect(new DirectVtopAuthClient({ ...options, fetch: fetchMock }).verifySession({
      cookies: "JSESSIONID=session-a",
      csrf: "dashboard-csrf",
      authorizedId: "25BCE1225",
      semesterId: "CH20262701",
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 60_000),
    })).resolves.toEqual({ csrf: undefined });
    expect(requests).toEqual([{ path: "/vtop/studentsRecord/StudentProfileAllView", body: expect.stringContaining("authorizedID=25BCE1225") }]);
  });

  it.each([
    ["redirect to login", async () => new Response(null, { status: 302, headers: { location: "/vtop/login" } })],
    ["HTTP authorization failure", async () => html("denied", { status: 403 })],
    ["invalid CSRF page", async () => html("Invalid CSRF token. Session expired.")],
  ])("marks an authenticated session expired on %s", async (_label, fetcher) => {
    await expect(new DirectVtopAuthClient({ ...options, fetch: fetcher }).verifySession({
      cookies: "JSESSIONID=session-a",
      csrf: "dashboard-csrf",
      authorizedId: "25BCE1225",
      semesterId: "CH20262701",
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 60_000),
    })).rejects.toMatchObject({ code: "SESSION_EXPIRED" });
  });

  it("maps invalid CAPTCHA and credentials to separate safe errors", async () => {
    const invalidCaptcha = new DirectVtopAuthClient({ ...options, fetch: async () => html("Invalid Captcha") });
    await expect(invalidCaptcha.completeLogin({ ...credentials, cookies: "cookiesession1=x", csrf: "csrf" }, "BAD123")).rejects.toMatchObject({ code: "INVALID_CAPTCHA" });
    const invalidCredentials = new DirectVtopAuthClient({ ...options, fetch: async () => html("Invalid Login Id / Password") });
    await expect(invalidCredentials.completeLogin({ ...credentials, cookies: "cookiesession1=x", csrf: "csrf" }, "ABC123")).rejects.toMatchObject({ code: "INVALID_CREDENTIALS" });
  });

  it("rejects missing setup CSRF, missing cookies, and missing authorized ID", async () => {
    await expect(new DirectVtopAuthClient({ ...options, fetch: async () => html("<form></form>") }).beginLogin(credentials)).rejects.toMatchObject({ code: "MISSING_CSRF" });
    const noCookies = vi.fn<typeof fetch>(async input => new URL(String(input)).pathname.includes("prelogin") ? html(setupHtml) : html(loginHtml));
    await expect(new DirectVtopAuthClient({ ...options, fetch: noCookies }).beginLogin(credentials)).rejects.toMatchObject({ code: "MISSING_SESSION" });
    await expect(new DirectVtopAuthClient({ ...options, fetch: async () => html("<input name='_csrf' value='new'>") }).completeLogin({ ...credentials, cookies: "cookiesession1=x", csrf: "csrf" }, "ABC123")).rejects.toMatchObject({ code: "MISSING_AUTHORIZED_ID" });
  });

  it("maps timeouts and VTOP unavailability without returning network details", async () => {
    vi.useFakeTimers();
    const waitingFetch = vi.fn<typeof fetch>(async (_input, init) => new Promise((_resolve, reject) => init?.signal?.addEventListener("abort", () => reject(Object.assign(new Error("private socket detail"), { name: "AbortError" })))));
    const assertion = expect(new VtopHttpClient(new CookieJar(), { ...options, fetch: waitingFetch }).get("/vtop/prelogin/setup")).rejects.toMatchObject({ code: "TIMEOUT", message: "TIMEOUT" });
    await vi.advanceTimersByTimeAsync(1000);
    await assertion;
    await expect(new VtopHttpClient(new CookieJar(), { ...options, fetch: async () => html("down", { status: 503 }) }).get("/vtop/open/page")).rejects.toMatchObject({ code: "UNAVAILABLE" });
  });

  it("requires HTTPS and uses the platform TLS verifier", async () => {
    expect(() => new VtopHttpClient(new CookieJar(), { baseUrl: "http://vtop.example/", fetch })).toThrow(expect.objectContaining({ code: "NOT_CONFIGURED" }));
    const source = readFileSync(new URL("../client.ts", import.meta.url), "utf8");
    expect(source).not.toMatch(/rejectUnauthorized|NODE_TLS_REJECT_UNAUTHORIZED|https\.Agent/);
  });
});
