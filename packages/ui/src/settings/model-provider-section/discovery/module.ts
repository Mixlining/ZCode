export const modelDiscoveryUiModule = {
  id: "model-discovery-ui",
  requires: ["ui", "provider"],
  provides: ["model-discovery-ui"],
  publicEntrypoints: ["contract.ts"],
} as const;
