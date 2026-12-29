const DEFAULT_MODEL = "gpt-6-luna";

/** The model every AI feature uses. Set OPENAI_MODEL to override it. */
export function getAiModel() {
  return process.env.OPENAI_MODEL?.trim() || DEFAULT_MODEL;
}

/**
 * Extra request settings for the model. GPT-6 Luna reasons by default, and that
 * reasoning counts against max_output_tokens, so the short job-title check could
 * run out before it answers. These are extraction tasks, so reasoning is off.
 * Other models may reject the setting, so it is sent only to GPT-6 Luna.
 */
export function getAiModelOptions(model: string) {
  return model.startsWith("gpt-6-luna") ? { reasoning: { effort: "none" } } : {};
}
