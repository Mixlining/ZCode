import {
  buildSystemPromptAssemblyPreview,
  resetBuiltinSystemPromptSettings,
  type SystemPromptSettings,
} from "./contract.js";

const settings: SystemPromptSettings = {
  sections: {
    cli_prefix: { enabled: true, customContent: "Custom CLI prefix" },
    desktop_context: { enabled: true },
  },
  customSections: [
    { id: "rule-1", name: "Repo Rule", content: "Always verify builds.", enabled: true },
  ],
};

export const previewExample = buildSystemPromptAssemblyPreview(settings, {
  midConversationSystem: true,
  hasGenUiOutputDirectory: true,
  memoryEnabled: true,
  totalTokensReminderEnabled: false,
});

export const resetExample = resetBuiltinSystemPromptSettings(settings);
