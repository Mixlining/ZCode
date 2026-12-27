import { ModelConfig, type PersonalModelEntry } from "./contract.js";
export const pendingRule: PersonalModelEntry = {
  modelId: "example",
  pendingConfirmationList: ["maxOutputTokens", "reasoningLevels"],
  config: ModelConfig.fromData({ enabled: true }),
};
