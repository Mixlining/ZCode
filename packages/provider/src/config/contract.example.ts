import { ModelConfig, type PersonalModelEntry } from "./contract.js";
export const pendingRule: PersonalModelEntry = {
  modelId: "example",
  pendingConfirmation: true,
  config: ModelConfig.fromData({ enabled: true }),
};
