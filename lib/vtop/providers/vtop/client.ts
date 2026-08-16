import "server-only";
import { getCACertificates, setDefaultCACertificates } from "node:tls";
import { VtopIntegrationError } from "../../types";
import { SECTIGO_RSA_DOMAIN_VALIDATION_SECURE_SERVER_CA } from "./certificates";
import type { VtopCookieJar } from "./types";

const preservedCookieNames = new Set(["SERVERID", "cookiesession1", "JSESSIONID"]);
let systemCertificatesConfigured = false;

function configureVerifiedSystemCertificates() {
  if (systemCertificatesConfigured) return;
  setDefaultCACertificates([...new Set([
    ...getCACertificates("default"),
    ...getCACertificates("system"),
    SECTIGO_RSA_DOMAIN_VALIDATION_SECURE_SERVER_CA,
  ])]);
  systemCertificatesConfigured = true;
}

function splitSetCookie(value: string) {
  return value.split(/,(?=\s*[^;,\s]+=)/g);
}

function setCookieValues(headers: Headers) {
  const enhanced = headers as Headers & { getSetCookie?: () => string[] };
  return enhanced.getSetCookie?.() ?? splitSetCookie(headers.get("set-cookie") ?? "");
}

export class CookieJar implements VtopCookieJar {
  private readonly values = new Map<string, string>();

  constructor(cookieHeader?: string) {
    for (const part of cookieHeader?.split(/;\s*/) ?? []) {
      const separator = part.indexOf("=");
      if (separator <= 0) continue;
      const name = part.slice(0, separator).trim();
      const value = part.slice(separator + 1).trim();
      if (preservedCookieNames.has(name) && value) this.values.set(name, value);
    }
  }

  merge(headers: Headers) {
    for (const cookie of setCookieValues(headers)) {
      const pair = cookie.split(";", 1)[0] ?? "";
      const separator = pair.indexOf("=");
      if (separator <= 0) continue;
      const name = pair.slice(0, separator).trim();
      const value = pair.slice(separator + 1).trim();
      if (!preservedCookieNames.has(name)) continue;
      if (!value || /max-age=0/i.test(cookie)) this.values.delete(name);
      else this.values.set(name, value);
    }
  }

  header() {
    return [...this.values].map(([name, value]) => `${name}=${value}`).join("; ");
  }
}

function configuredBaseUrl(value?: string) {
  const configured = value?.trim() || process.env.VTOP_BASE_URL?.trim();
  if (!configured) throw new VtopIntegrationError("NOT_CONFIGURED");
  let url: URL;
  try {
    url = new URL(configured);
  } catch {
    throw new VtopIntegrationError("NOT_CONFIGURED");
  }
  if (url.protocol !== "https:" || url.username || url.password || url.pathname !== "/") {
    throw new VtopIntegrationError("NOT_CONFIGURED");
  }
  return url;
}

function requestTimeoutMs() {
  const configured = Number(process.env.VTOP_AUTH_TIMEOUT_MS ?? 10_000);
  return Number.isFinite(configured) ? Math.min(Math.max(configured, 1_000), 30_000) : 10_000;
}

export class VtopHttpClient {
  readonly baseUrl: URL;

  constructor(
    private readonly jar: CookieJar,
    options: { baseUrl?: string; fetch?: typeof fetch } = {},
  ) {
    configureVerifiedSystemCertificates();
    this.baseUrl = configuredBaseUrl(options.baseUrl);
    this.fetcher = options.fetch ?? fetch;
  }

  private readonly fetcher: typeof fetch;

  url(path: string) {
    const url = new URL(path, this.baseUrl);
    if (url.origin !== this.baseUrl.origin) throw new VtopIntegrationError("UNEXPECTED_RESPONSE");
    return url;
  }

  async request(path: string, init: RequestInit = {}) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), requestTimeoutMs());
    const headers = new Headers(init.headers);
    headers.set("accept", "text/html,application/xhtml+xml");
    headers.set("user-agent", "Mozilla/5.0 (compatible; VBottom/1.0; direct VTOP client)");
    const cookie = this.jar.header();
    if (cookie) headers.set("cookie", cookie);
    try {
      const response = await this.fetcher(this.url(path), {
        ...init,
        headers,
        cache: "no-store",
        redirect: init.redirect ?? "manual",
        signal: controller.signal,
      });
      this.jar.merge(response.headers);
      if (response.status >= 500) throw new VtopIntegrationError("UNAVAILABLE");
      if (response.status === 401 || response.status === 403) throw new VtopIntegrationError("SESSION_EXPIRED");
      if (response.status >= 400) throw new VtopIntegrationError("UNEXPECTED_RESPONSE");
      return response;
    } catch (error) {
      if (error instanceof VtopIntegrationError) throw error;
      if (error instanceof Error && error.name === "AbortError") throw new VtopIntegrationError("TIMEOUT");
      throw new VtopIntegrationError("NETWORK_FAILURE");
    } finally {
      clearTimeout(timeout);
    }
  }

  async get(path: string, redirectCount = 0): Promise<Response> {
    const response = await this.request(path, { method: "GET" });
    if (![301, 302, 303, 307, 308].includes(response.status)) return response;
    if (redirectCount >= 5) throw new VtopIntegrationError("UNEXPECTED_RESPONSE");
    const location = response.headers.get("location");
    if (!location) throw new VtopIntegrationError("UNEXPECTED_RESPONSE");
    const destination = this.url(location);
    return this.get(`${destination.pathname}${destination.search}`, redirectCount + 1);
  }

  async postForm(path: string, fields: Record<string, string>, referer?: string, authenticated = false) {
    const headers = new Headers({ "content-type": "application/x-www-form-urlencoded" });
    if (referer) headers.set("referer", this.url(referer).toString());
    const response = await this.request(path, { method: "POST", headers, body: new URLSearchParams(fields).toString() });
    if (authenticated && [301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location") ?? "";
      if (/\/vtop\/(?:login|prelogin)(?:[/?#]|$)/i.test(location)) throw new VtopIntegrationError("SESSION_EXPIRED");
    }
    return response;
  }

  async html(response: Response) {
    const contentType = response.headers.get("content-type") ?? "";
    if (contentType && !contentType.includes("text/html") && !contentType.includes("text/plain")) {
      throw new VtopIntegrationError("UNEXPECTED_RESPONSE");
    }
    const body = await response.text();
    if (!body || body.length > 5_000_000) throw new VtopIntegrationError("UNEXPECTED_RESPONSE");
    return body;
  }
}
