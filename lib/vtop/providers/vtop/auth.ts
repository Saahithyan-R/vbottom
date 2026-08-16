import "server-only";
import type { VtopDirectAuthClient, VtopPendingAuthSecrets, VtopSessionData } from "../../types";
import { VtopIntegrationError } from "../../types";
import { CookieJar, VtopHttpClient } from "./client";
import { parseAuthenticationHtml, parseCaptchaFragment, parseLoginHtml, parseSemesterOptions, parseSetupHtml, parseTimetableHtml, parseVerifiedProfileHtml } from "./parser";

const maximumSemesterProbes = 3;

export class DirectVtopAuthClient implements VtopDirectAuthClient {
  constructor(private readonly options: { baseUrl?: string; fetch?: typeof fetch } = {}) {}

  async beginLogin(credentials: { username: string; password: string }) {
    const jar = new CookieJar();
    const client = new VtopHttpClient(jar, this.options);
    const setupCsrf = parseSetupHtml(await client.html(await client.get("/vtop/prelogin/setup")));
    await client.postForm("/vtop/prelogin/setup", { _csrf: setupCsrf, flag: "VTOP" });
    const login = parseLoginHtml(await client.html(await client.get("/vtop/login")));
    const captchaImage = login.captchaImage
      ?? parseCaptchaFragment(await client.html(await client.get("/vtop/get/new/captcha")));
    const cookies = jar.header();
    if (!cookies) throw new VtopIntegrationError("MISSING_SESSION");
    return {
      captchaImage,
      secrets: { username: credentials.username, password: credentials.password, cookies, csrf: login.csrf },
    };
  }

  async completeLogin(secrets: VtopPendingAuthSecrets, captchaAnswer: string) {
    const jar = new CookieJar(secrets.cookies);
    const client = new VtopHttpClient(jar, this.options);
    const loginResponse = await client.postForm("/vtop/login", {
      _csrf: secrets.csrf,
      username: secrets.username,
      password: secrets.password,
      captchaStr: captchaAnswer,
    });

    let html: string;
    if ([301, 302, 303, 307, 308].includes(loginResponse.status)) {
      const location = loginResponse.headers.get("location");
      if (!location) throw new VtopIntegrationError("UNEXPECTED_RESPONSE");
      html = await client.html(await client.get(location));
    } else {
      html = await client.html(loginResponse);
    }
    const authenticated = parseAuthenticationHtml(html);
    const cookies = jar.header();
    if (!cookies) throw new VtopIntegrationError("MISSING_SESSION");
    const semesterId = authenticated.semesterId
      ?? await this.resolveSemester({ ...authenticated, cookies, createdAt: new Date(), expiresAt: new Date(Date.now() + 60_000) });
    return { ...authenticated, semesterId, cookies };
  }

  async resolveSemester(session: VtopSessionData) {
    if (session.semesterId) return session.semesterId;
    const client = new VtopHttpClient(new CookieJar(session.cookies), this.options);
    const fields = {
      authorizedID: session.authorizedId,
      _csrf: session.csrf,
      verifyMenu: "true",
      nocache: Date.now().toString(),
    };
    const page = await client.html(await client.postForm("/vtop/academics/common/StudentTimeTableChn", fields, "/vtop/open/page", true));
    const semesters = parseSemesterOptions(page);
    for (const semester of semesters.slice(0, maximumSemesterProbes)) {
      try {
        const timetable = await client.html(await client.postForm("/vtop/processViewTimeTable", {
          authorizedID: session.authorizedId,
          semesterSubId: semester.id,
          _csrf: session.csrf,
          x: Date.now().toString(),
        }, "/vtop/open/page", true));
        if (parseTimetableHtml(timetable).length) return semester.id;
      } catch (error) {
        if (error instanceof VtopIntegrationError && error.code !== "UNEXPECTED_RESPONSE") throw error;
      }
    }
    return semesters[0].id;
  }

  async verifySession(session: VtopSessionData) {
    const client = new VtopHttpClient(new CookieJar(session.cookies), this.options);
    const html = await client.html(await client.postForm("/vtop/studentsRecord/StudentProfileAllView", {
      authorizedID: session.authorizedId,
      _csrf: session.csrf,
      verifyMenu: "true",
      nocache: Date.now().toString(),
    }, "/vtop/open/page", true));
    return parseVerifiedProfileHtml(html);
  }
}
