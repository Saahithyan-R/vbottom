import { getCACertificates, setDefaultCACertificates } from "node:tls";
import { SECTIGO_RSA_DOMAIN_VALIDATION_SECURE_SERVER_CA } from "../lib/vtop/providers/vtop/certificates";

async function main() {
  const configured = process.env.VTOP_BASE_URL?.trim() || "https://vtopcc.vit.ac.in";
  const baseUrl = new URL(configured);
  if (baseUrl.protocol !== "https:" || baseUrl.username || baseUrl.password || baseUrl.pathname !== "/") {
    throw new Error("VTOP_BASE_URL must be an HTTPS origin.");
  }

  setDefaultCACertificates([...new Set([
    ...getCACertificates("default"),
    SECTIGO_RSA_DOMAIN_VALIDATION_SECURE_SERVER_CA,
  ])]);

  const response = await fetch(new URL("/vtop/login", baseUrl), {
    redirect: "manual",
    signal: AbortSignal.timeout(15_000),
  });
  if (response.status >= 400) throw new Error(`VTOP TLS check returned HTTP ${response.status}.`);
  console.log(`VTOP TLS verification: OK (HTTP ${response.status})`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "VTOP TLS verification failed.");
  process.exitCode = 1;
});
