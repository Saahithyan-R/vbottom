export type VtopErrorCode =
  | "INVALID_CREDENTIALS"
  | "CAPTCHA_REQUIRED"
  | "INVALID_CAPTCHA"
  | "CAPTCHA_EXPIRED"
  | "CAPTCHA_UNSUPPORTED"
  | "AUTHENTICATION_FAILED"
  | "UNAVAILABLE"
  | "NETWORK_FAILURE"
  | "TIMEOUT"
  | "MISSING_SESSION"
  | "MISSING_AUTHORIZED_ID"
  | "MISSING_CSRF"
  | "SESSION_EXPIRED"
  | "INVALID_SESSION"
  | "UNEXPECTED_RESPONSE"
  | "CONNECTION_REQUIRED"
  | "SEMESTER_UNAVAILABLE"
  | "UNSUPPORTED_OPERATION"
  | "NOT_CONFIGURED";

export class VtopIntegrationError extends Error {
  constructor(public readonly code: VtopErrorCode) {
    super(code);
    this.name = "VtopIntegrationError";
  }
}

export interface VtopCredentials {
  username: string;
  password: string;
}

export interface SafeVtopAuthChallenge {
  challengeToken: string;
  captchaImage: string;
  expiresAt: Date;
}

export interface VtopPendingAuthSecrets extends VtopCredentials {
  cookies: string;
  csrf: string;
}

export interface VtopAuthenticatedSecrets {
  cookies: string;
  csrf: string;
  authorizedId: string;
  semesterId?: string;
}

export interface VtopDirectAuthClient {
  beginLogin(credentials: VtopCredentials): Promise<{ captchaImage: string; secrets: VtopPendingAuthSecrets }>;
  completeLogin(secrets: VtopPendingAuthSecrets, captchaAnswer: string): Promise<VtopAuthenticatedSecrets>;
  verifySession(session: VtopSessionData): Promise<{ csrf?: string }>;
  resolveSemester(session: VtopSessionData): Promise<string>;
}

export interface VtopAuthChallengeStore {
  save(userId: string, tokenHash: string, encryptedPayload: string, expiresAt: Date): Promise<void>;
  consume(userId: string, tokenHash: string, now: Date): Promise<string | null>;
  deleteForUser(userId: string): Promise<void>;
}

export interface VtopSessionSecrets {
  cookies: string;
  csrf: string;
}

export interface VtopSessionData extends VtopSessionSecrets {
  authorizedId: string;
  semesterId?: string;
  createdAt: Date;
  expiresAt: Date;
}

export interface SafeVtopConnection {
  connected: true;
  authorizedId: string;
  semesterId?: string;
  expiresAt: Date;
}

export interface VtopAuthClient {
  login(credentials: VtopCredentials): Promise<unknown>;
}

export interface VtopSessionStore {
  save(userId: string, session: VtopSessionData): Promise<void>;
  find(userId: string): Promise<VtopSessionData | null>;
  delete(userId: string): Promise<void>;
}
