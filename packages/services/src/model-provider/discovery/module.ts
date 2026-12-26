export const modelCatalogHttpModule = {
  id: "model-catalog-http",
  requires: ["provider", "shared"],
  provides: ["model-catalog-http"],
  publicEntrypoints: ["contract.ts"],
} as const;
