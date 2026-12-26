export const modelDiscoveryModule = {
  id: "model-discovery",
  requires: ["provider-config"],
  provides: ["model-discovery"],
  publicEntrypoints: ["contract.ts"],
} as const;
