import "server-only";

// Compatibility export for server modules. Phase 2G replaces the generic JSON
// adapter with VBottom's direct, TLS-verified VTOP provider.
export { DirectVtopProvider, createVtopProvider } from "./providers/vtop";
