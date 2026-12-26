import type { DiscoveryActions } from "./contract.js";

export const emptyCatalog: DiscoveryActions = {
  load: async () => ({ revision: 1, rows: [], confirmed: [], missing: [], changed: [] }),
  apply: async (_providerId, revision) => revision + 1,
};
