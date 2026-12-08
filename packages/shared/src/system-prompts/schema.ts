import { z } from "zod";
import {
  BUILTIN_SYSTEM_PROMPT_SECTION_IDS,
  SYSTEM_PROMPT_CONTENT_MAX_CHARS,
  SYSTEM_PROMPT_CUSTOM_NAME_MAX_CHARS,
  SYSTEM_PROMPT_CUSTOM_SECTIONS_MAX,
} from "./defaults.js";

export const builtinSystemPromptSectionIdSchema = z.enum(BUILTIN_SYSTEM_PROMPT_SECTION_IDS);

export const nonBlankPromptContentSchema = z
  .string()
  .refine((value) => value.trim().length > 0, {
    message: "Prompt content cannot be empty or whitespace-only",
  })
  .max(SYSTEM_PROMPT_CONTENT_MAX_CHARS);

export const builtinSystemPromptSectionOverrideSchema = z
  .object({
    enabled: z.boolean(),
    customContent: nonBlankPromptContentSchema.optional(),
  })
  .strict();

export type BuiltinSystemPromptSectionOverride = z.infer<
  typeof builtinSystemPromptSectionOverrideSchema
>;

export const customSystemPromptSectionSchema = z
  .object({
    id: z.string().trim().min(1).max(128),
    name: z.string().trim().min(1).max(SYSTEM_PROMPT_CUSTOM_NAME_MAX_CHARS),
    content: nonBlankPromptContentSchema,
    enabled: z.boolean(),
  })
  .strict();

export type CustomSystemPromptSection = z.infer<typeof customSystemPromptSectionSchema>;

export const systemPromptSettingsSchema = z
  .object({
    sections: z
      .partialRecord(builtinSystemPromptSectionIdSchema, builtinSystemPromptSectionOverrideSchema)
      .optional(),
    customSections: z
      .array(customSystemPromptSectionSchema)
      .max(SYSTEM_PROMPT_CUSTOM_SECTIONS_MAX)
      .optional(),
  })
  .strict();

export type SystemPromptSettings = z.infer<typeof systemPromptSettingsSchema>;
