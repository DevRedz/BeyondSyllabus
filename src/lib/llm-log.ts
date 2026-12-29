import { getSupabase } from "./supabase";

export type LlmFeature = "role_check" | "syllabus_analysis" | "assignment_prepare" | "course_import";

export type LlmCallContext = {
  feature: LlmFeature;
  user: { id: string; email?: string | null };
  courseId?: string | null;
  offeringId?: string | null;
  /** Document text that is sent to the model but must not be stored in the log. */
  sensitiveTexts?: string[];
  /** Set when the answer quotes a private document, so only its length is logged. */
  omitResponse?: boolean;
};

type ContentPart = { type?: string; text?: string; image_url?: string };
type InputMessage = { role?: string; content?: ContentPart[] | string };
type ResponsesBody = { model?: string; input?: InputMessage[] } & Record<string, unknown>;

type ResponsesResult = {
  model?: string;
  error?: { message?: string };
  usage?: { input_tokens?: number; output_tokens?: number };
  output?: Array<{ content?: Array<{ type?: string; text?: string; refusal?: string }> }>;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Text of one role's messages. Images are replaced by a short note, never stored. */
function textFor(input: InputMessage[], role: string) {
  return input
    .filter((message) => message.role === role)
    .flatMap((message) =>
      typeof message.content === "string"
        ? [message.content]
        : (message.content ?? []).map((part) => {
            if (part.type === "input_text") return part.text ?? "";
            if (part.type === "input_image") {
              const kb = Math.round(((part.image_url ?? "").length * 3) / 4 / 1024);
              return `[image omitted, about ${kb} KB]`;
            }
            return `[${part.type ?? "unknown"} omitted]`;
          }),
    )
    .join("\n\n");
}

/** Replaces private document text with a short note that keeps only its length. */
export function redact(text: string, sensitiveTexts: string[] = []) {
  return sensitiveTexts
    .filter(Boolean)
    .reduce(
      (result, secret) =>
        result.split(secret).join(`[document text omitted, ${secret.length} characters]`),
      text,
    );
}

/**
 * Calls the OpenAI Responses API and records the request in public.llm_calls.
 * Returns the untouched Response, so callers read it exactly as before.
 * Logging never makes the student's request fail.
 */
export async function openaiResponses(
  context: LlmCallContext,
  apiKey: string,
  body: ResponsesBody,
  signal?: AbortSignal,
): Promise<Response> {
  const started = Date.now();
  const { input = [], model = "", ...params } = body;
  const base = {
    user_id: context.user.id,
    user_email: context.user.email ?? null,
    feature: context.feature,
    course_id: context.courseId && UUID.test(context.courseId) ? context.courseId : null,
    offering_id: context.offeringId && UUID.test(context.offeringId) ? context.offeringId : null,
    model,
    system_prompt: textFor(input, "system"),
    user_prompt: redact(textFor(input, "user"), context.sensitiveTexts),
    request_params: params,
  };

  let response: Response;
  try {
    response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
  } catch (cause) {
    await record({
      ...base,
      status: "failed",
      error: cause instanceof Error ? cause.message : "The request could not be sent.",
      duration_ms: Date.now() - started,
    });
    throw cause;
  }

  const result = (await response.clone().json().catch(() => null)) as ResponsesResult | null;
  const parts = result?.output?.flatMap((item) => item.content ?? []) ?? [];
  const text = parts
    .filter((part) => part.type === "output_text")
    .map((part) => part.text ?? "")
    .join("")
    .trim();
  const refusal = parts.find((part) => part.type === "refusal")?.refusal;
  const failed = !response.ok || !text || Boolean(refusal);

  await record({
    ...base,
    response_model: result?.model ?? null,
    response_text: text && context.omitResponse ? redact(text, [text]) : text || null,
    status: failed ? "failed" : "succeeded",
    http_status: response.status,
    error: failed
      ? result?.error?.message ?? refusal ?? (response.ok ? "The model returned no text." : `HTTP ${response.status}`)
      : null,
    input_tokens: result?.usage?.input_tokens ?? null,
    output_tokens: result?.usage?.output_tokens ?? null,
    duration_ms: Date.now() - started,
  });
  return response;
}

async function record(row: Record<string, unknown>) {
  try {
    const { error } = await getSupabase().from("llm_calls").insert(row);
    if (error) console.error(`llm_calls insert failed: ${error.message}`);
  } catch (cause) {
    console.error("llm_calls insert failed", cause);
  }
}
