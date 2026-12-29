import { beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE as deleteCourse } from "../src/app/api/profile/courses/[courseId]/route";
import { DELETE as deleteItem, PATCH as editItem } from "../src/app/api/profile/items/[itemId]/route";
import { PUT as saveLayout } from "../src/app/api/resume/layout/route";
import { POST as voteOnBullet } from "../src/app/api/resume-bullets/[bulletId]/vote/route";
import { FakeSupabase } from "./helpers/fake-supabase";
import { ALICE, BOB, COURSE_ID, apiRequest, authClient, params, state } from "./helpers/setup";

vi.mock("../src/lib/supabase", () => ({ getSupabase: () => state.db }));
vi.mock("../src/lib/supabase/server", () => ({ createClient: async () => authClient }));

const ALICE_ITEM = "11111111-1111-4111-8111-111111111111";
const BOB_ITEM = "22222222-2222-4222-8222-222222222222";
const BOB_PRIVATE_ITEM = "33333333-3333-4333-8333-333333333333";

function bullet(id: string, userId: string, isPublic: boolean) {
  return {
    id, user_id: userId, course_id: COURSE_ID, item_type: "resume_bullet",
    generated_text: `text of ${id}`, is_public: isPublic, resume_section: null, resume_position: null,
  };
}

beforeEach(() => {
  state.user = ALICE;
  state.db = new FakeSupabase({
    ai_generations: [
      bullet(ALICE_ITEM, ALICE.id, false),
      bullet(BOB_ITEM, BOB.id, true),
      bullet(BOB_PRIVATE_ITEM, BOB.id, false),
    ],
    user_courses: [
      { id: "uc-a", user_id: ALICE.id, course_id: COURSE_ID, status: "completed" },
      { id: "uc-b", user_id: BOB.id, course_id: COURSE_ID, status: "completed" },
    ],
    user_course_history: [
      { id: "h-a", user_id: ALICE.id, course_id: COURSE_ID },
      { id: "h-b", user_id: BOB.id, course_id: COURSE_ID },
    ],
    course_skills: [{ id: "skill", course_id: COURSE_ID }],
    course_skill_votes: [
      { id: "sv-a", user_id: ALICE.id, course_skill_id: "skill", vote: 1 },
      { id: "sv-b", user_id: BOB.id, course_skill_id: "skill", vote: 1 },
    ],
    votes: [{ id: "v-b", user_id: BOB.id, generation_id: BOB_ITEM, vote_value: 1 }],
  });
});

const bobsRows = () =>
  structuredClone(
    Object.values(state.db.tables).flat().filter((row) => row.user_id === BOB.id),
  );

describe("another student's data", () => {
  it("cannot be edited", async () => {
    const before = bobsRows();
    const response = await editItem(apiRequest("PATCH", { text: "hacked" }), params({ itemId: BOB_ITEM }));
    expect(response.status).toBe(404);
    expect(bobsRows()).toEqual(before);
  });

  it("cannot be deleted", async () => {
    const before = bobsRows();
    const response = await deleteItem(apiRequest("DELETE"), params({ itemId: BOB_ITEM }));
    expect(response.status).toBe(404);
    expect(bobsRows()).toEqual(before);
  });

  it("cannot be placed on a resume, even next to an owned item", async () => {
    const before = bobsRows();
    const items = [
      { id: ALICE_ITEM, section: "projects", position: 0 },
      { id: BOB_ITEM, section: "projects", position: 1 },
    ];
    const response = await saveLayout(apiRequest("PUT", { items }));
    expect(response.status).toBe(403);
    expect(bobsRows()).toEqual(before);
  });

  it("survives when a classmate removes the same course", async () => {
    const before = bobsRows();
    const response = await deleteCourse(apiRequest("DELETE"), params({ courseId: COURSE_ID }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ deletedSkills: 0, deletedBullets: 1, deletedSections: 1 });
    expect(bobsRows()).toEqual(before);
    expect(Object.values(state.db.tables).flat().filter((row) => row.user_id === ALICE.id)).toEqual([]);
  });

  it("does not let a student remove a course only a classmate has", async () => {
    state.db.tables.user_courses = state.db.tables.user_courses.filter((row) => row.user_id === BOB.id);
    const response = await deleteCourse(apiRequest("DELETE"), params({ courseId: COURSE_ID }));
    expect(response.status).toBe(404);
  });

  it("cannot be voted on while it is private", async () => {
    const response = await voteOnBullet(apiRequest("POST", { vote: 1 }), params({ bulletId: BOB_PRIVATE_ITEM }));
    expect(response.status).toBe(404);
    expect(state.db.tables.votes).toHaveLength(1);
  });
});

describe("a student's own data", () => {
  it("can be edited, and the AI's wording is kept once", async () => {
    await editItem(apiRequest("PATCH", { text: "first edit" }), params({ itemId: ALICE_ITEM }));
    const response = await editItem(apiRequest("PATCH", { text: "second edit" }), params({ itemId: ALICE_ITEM }));
    expect(response.status).toBe(200);
    expect(state.db.tables.ai_generations[0]).toMatchObject({
      generated_text: "second edit",
      original_text: `text of ${ALICE_ITEM}`,
    });
  });

  it("can be deleted", async () => {
    const response = await deleteItem(apiRequest("DELETE"), params({ itemId: ALICE_ITEM }));
    expect(response.status).toBe(200);
    expect(state.db.tables.ai_generations.map((row) => row.id)).toEqual([BOB_ITEM, BOB_PRIVATE_ITEM]);
  });
});

describe("voting", () => {
  const vote = (value: unknown) =>
    voteOnBullet(apiRequest("POST", { vote: value }), params({ bulletId: BOB_ITEM }));

  it("counts one vote per student, however often they click", async () => {
    await vote(1);
    await vote(1);
    const response = await vote(-1);
    expect(await response.json()).toEqual({ userVote: -1, upvotes: 1, downvotes: 1 });
    expect(state.db.tables.votes).toHaveLength(2);
  });

  it("is refused to students who have not completed the course", async () => {
    state.db.tables.user_courses[0].status = "in_progress";
    expect((await vote(1)).status).toBe(403);
    expect(state.db.tables.votes).toHaveLength(1);
  });
});

describe("requests that are never allowed", () => {
  it("rejects signed-out visitors", async () => {
    state.user = null;
    const response = await deleteItem(apiRequest("DELETE"), params({ itemId: ALICE_ITEM }));
    expect(response.status).toBe(401);
    expect(state.db.tables.ai_generations).toHaveLength(3);
  });

  it("rejects requests sent from another website", async () => {
    const request = apiRequest("DELETE", undefined, "https://evil.example");
    const response = await deleteItem(request, params({ itemId: ALICE_ITEM }));
    expect(response.status).toBe(403);
    expect(state.db.tables.ai_generations).toHaveLength(3);
  });
});
