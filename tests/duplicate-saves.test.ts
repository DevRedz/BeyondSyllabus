import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as saveItems } from "../src/app/api/ai/curate/route";
import { POST as saveHistory } from "../src/app/api/profile/course-import/save/route";
import { FakeSupabase } from "./helpers/fake-supabase";
import { ALICE, COURSE_ID, apiRequest, authClient, state } from "./helpers/setup";

vi.mock("../src/lib/supabase", () => ({ getSupabase: () => state.db }));
vi.mock("../src/lib/supabase/server", () => ({ createClient: async () => authClient }));

beforeEach(() => {
  state.user = ALICE;
  state.db = new FakeSupabase({
    courses: [{ id: COURSE_ID, course_code: "COMS W4111", title: "Databases" }],
  });
});

describe("saving generated items", () => {
  const selection = {
    courseId: COURSE_ID,
    skills: [{ category: "Databases", name: "SQL", evidence: "Taught in week 2" }],
    bullets: ["Built a query planner"],
    bulletEvidence: "My private notes",
  };

  it("does not store the same items twice", async () => {
    const first = await saveItems(apiRequest("POST", selection));
    const second = await saveItems(apiRequest("POST", selection));
    expect(await first.json()).toMatchObject({ insertedSkills: 1, insertedBullets: 1 });
    expect(await second.json()).toMatchObject({ insertedSkills: 0, insertedBullets: 0 });
    expect(state.db.tables.ai_generations).toHaveLength(2);
  });

  it("removes private notes when a saved bullet is shared later", async () => {
    await saveItems(apiRequest("POST", selection));
    await saveItems(apiRequest("POST", { ...selection, shareSelectedItems: true }));
    const saved = state.db.tables.ai_generations.find((row) => row.item_type === "resume_bullet");
    expect(saved).toMatchObject({ is_public: true, evidence: null });
  });

  it("ignores a model name sent by the browser", async () => {
    await saveItems(apiRequest("POST", { ...selection, model: "fake-model" }));
    expect(state.db.tables.ai_generations.map((row) => row.model_name)).not.toContain("fake-model");
  });
});

describe("importing course history", () => {
  const courses = [{ courseId: COURSE_ID, year: 2025, semester: "Fall", section: "001", offeringId: null }];

  it("asks before touching a course that is already saved, then keeps one copy", async () => {
    expect(await (await saveHistory(apiRequest("POST", { courses }))).json()).toEqual({ saved: 1 });

    const repeat = await (await saveHistory(apiRequest("POST", { courses }))).json();
    expect(repeat).toMatchObject({ needsConfirmation: true, duplicates: [{ courseCode: "COMS W4111" }] });

    await saveHistory(apiRequest("POST", { courses, confirmExisting: true }));
    expect(state.db.tables.user_course_history).toHaveLength(1);
    expect(state.db.tables.user_courses).toHaveLength(1);
  });
});
