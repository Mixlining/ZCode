import type { DiscoveryAction } from "./contract.js";

export const importSelection = {
  kind: "import",
  models: [{ modelId: "example", fields: { contextWindow: 128000, supportsImage: false } }],
  confirmed: [],
  modelBadges: [],
} satisfies DiscoveryAction;
