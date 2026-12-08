import type { SystemPromptSettings } from "@zcode/shared";
import type { SystemPromptsSectionProps } from "./contract.js";

export function createExampleSystemPromptsProps(
  settings: SystemPromptSettings | undefined,
  onUpdateSettings: (next: SystemPromptSettings) => Promise<void>,
): SystemPromptsSectionProps {
  return {
    isDesktop: true,
    settings,
    settingsLoaded: true,
    memoryEnabled: true,
    totalTokensReminderEnabled: false,
    onUpdateSettings,
  };
}
