export const providerConfigModule = {
  id: "provider-config",
  requires: ["shared"],
  provides: ["provider-config"],
  publicEntrypoints: ["contract.ts", "index.ts", "provider-data-schema.ts", "../config-overlay.ts"],
} as const;
