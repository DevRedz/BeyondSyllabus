import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as analyze } from "../src/app/api/ai/extract/route";
import { openaiResponses } from "../src/lib/llm-log";
import { FakeSupabase } from "./helpers/fake-supabase";
import { ALICE, COURSE_ID, apiRequest, authClient, state } from "./helpers/setup";

vi.mock("../src/lib/supabase", () => ({ getSupabase: () => state.db }));
vi.mock("../src/lib/supabase/server", () => ({ createClient: async () => authClient }));

const openai = vi.fn<typeof fetch>();

const reply = (content: object, status = 200) => () =>
  Promise.resolve(Response.json({ model: "gpt-test", output: [{ content: [content] }] }, { status }));
const text = (value: unknown) =>
  reply({ type: "output_text", text: typeof value === "string" ? value : JSON.stringify(value) });

const goodAnalysis = {
  course_name: "Databases",
  source_readable: true,
  skillsets: [{ category: "Databases", skills: [{ name: "SQL", evidence: "SQL" }] }],
  resume_bullets: ["Built a query planner"],
};

beforeEach(() => {
  openai.mockReset();
  vi.stubGlobal("fetch", openai);
  vi.stubEnv("OPENAI_API_KEY", "test-key");
  vi.spyOn(console, "error").mockImplementation(() => {});
  state.user = ALICE;
  state.db = new FakeSupabase({
    courses: [{ id: COURSE_ID, course_code: "COMS W4111", title: "Databases" }],
    courses_2627catalog_versions: [{ course_id: COURSE_ID, description: "Relational databases and SQL." }],
  });
});

function analyzeCourse(extra: Record<string, string> = {}) {
  const form = new FormData();
  form.set("courseId", COURSE_ID);
  for (const [key, value] of Object.entries(extra)) form.set(key, value);
  return analyze(apiRequest("POST", form));
}

describe("syllabus analysis", () => {
  it("returns the analysis and adds the course to the profile", async () => {
    openai.mockImplementation(text(goodAnalysis));
    const response = await analyzeCourse();
    expect(response.status).toBe(200);
    expect((await response.json()).analysis.resume_bullets).toEqual(["Built a query planner"]);
    expect(state.db.tables.user_courses).toHaveLength(1);
  });

  it.each([
    ["is rate limited", reply({}, 429), 429],
    ["has an outage", reply({}, 500), 502],
    ["refuses", reply({ type: "refusal", refusal: "No." }), 422],
    ["returns broken JSON", text("{not json"), 502],
    ["returns too many bullets", text({ ...goodAnalysis, resume_bullets: ["a", "b", "c", "d"] }), 502],
    ["cannot read the source", text({ ...goodAnalysis, source_readable: false }), 422],
  ])("saves nothing when OpenAI %s", async (_name, implementation, status) => {
    openai.mockImplementation(implementation);
    const response = await analyzeCourse();
    expect(response.status).toBe(status);
    expect((await response.json()).error).toEqual(expect.any(String));
    expect(state.db.tables.user_courses ?? []).toEqual([]);
  });

  it("drops accomplishment bullets when the student did not do the assignment", async () => {
    openai.mockImplementation(text(goodAnalysis));
    const response = await analyzeCourse({ assignmentTitle: "Homework 1", assignmentStatus: "not_completed" });
    expect((await response.json()).analysis.resume_bullets).toEqual([]);
  });

  it("answers with an error when OpenAI cannot be reached", async () => {
    openai.mockRejectedValue(new Error("network down"));
    const response = await analyzeCourse();
    expect(response.status).toBe(502);
  });
});

describe("LLM call log", () => {
  const call = (sensitiveTexts?: string[]) =>
    openaiResponses(
      { feature: "course_import", user: ALICE, sensitiveTexts },
      "test-key",
      { model: "gpt-test", input: [{ role: "user", content: [{ type: "input_text", text: "Read: Maya, GPA 3.9" }] }] },
    );

  it("sends private text to the model but never stores it", async () => {
    openai.mockImplementation(text("ok"));
    await call(["Maya, GPA 3.9"]);
    expect(String(openai.mock.calls[0][1]?.body)).toContain("Maya, GPA 3.9");
    expect(state.db.tables.llm_calls[0]).toMatchObject({
      status: "succeeded",
      user_prompt: "Read: [document text omitted, 13 characters]",
    });
  });

  it("still returns the answer when the log cannot be written", async () => {
    state.db.failWrites.add("llm_calls");
    openai.mockImplementation(text("ok"));
    expect((await call()).status).toBe(200);
  });

  it("records a request that never reached OpenAI", async () => {
    openai.mockRejectedValue(new Error("network down"));
    await expect(call()).rejects.toThrow("network down");
    expect(state.db.tables.llm_calls[0]).toMatchObject({ status: "failed", error: "network down" });
  });
});
