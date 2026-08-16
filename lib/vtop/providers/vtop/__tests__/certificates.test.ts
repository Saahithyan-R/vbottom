import { X509Certificate } from "node:crypto";
import { describe, expect, it } from "vitest";
import { SECTIGO_RSA_DOMAIN_VALIDATION_SECURE_SERVER_CA } from "../certificates";

describe("VTOP TLS certificate chain", () => {
  it("bundles the expected official Sectigo intermediate", () => {
    const certificate = new X509Certificate(SECTIGO_RSA_DOMAIN_VALIDATION_SECURE_SERVER_CA);
    expect(certificate.subject).toContain("CN=Sectigo RSA Domain Validation Secure Server CA");
    expect(certificate.issuer).toContain("CN=USERTrust RSA Certification Authority");
    expect(certificate.fingerprint256).toBe("7F:A4:FF:68:EC:04:A9:9D:75:28:D5:08:5F:94:90:7F:4D:1D:D1:C5:38:1B:AC:DC:83:2E:D5:C9:60:21:46:76");
    expect(new Date(certificate.validTo).getTime()).toBeGreaterThan(Date.now());
  });
});
