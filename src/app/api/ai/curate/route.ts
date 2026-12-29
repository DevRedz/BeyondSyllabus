import { NextResponse, type NextRequest } from "next/server";
import { getAiModel } from "../../../../lib/ai-model";
import { getSupabase } from "../../../../lib/supabase";
import { createClient } from "../../../../lib/supabase/server";
import { getTargetRoleError, normalizeTargetRole } from "../../../../lib/target-role";

type SelectedSkill = {
  category: string;
  name: string;
  evidence: string;
  originalName?: string;
};

function isSelectedSkill(value: unknown): value is SelectedSkill {
  if (!value || typeof value !== "object") return false;
  const skill = value as Record<string, unknown>;
  return (
    typeof skill.category === "string" &&
    skill.category.trim().length > 0 &&
    skill.category.length <= 80 &&
    typeof skill.name === "string" &&
    skill.name.trim().length > 0 &&
    skill.name.length <= 160 &&
    typeof skill.evidence === "string" &&
    skill.evidence.length <= 1000 &&
    (skill.originalName === undefined ||
      (typeof skill.originalName === "string" && skill.originalName.length <= 160))
  );
}

function isMissingOriginalTextColumn(error: { code?: string; message?: string }) {
  return (
    error.code === "PGRST204" ||
    error.code === "42703" ||
    Boolean(error.message?.includes("original_text"))
  );
}

export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== request.nextUrl.origin) {
    return NextResponse.json(
      { error: "Request origin could not be verified." },
      { status: 403 },
    );
  }

  const authClient = await createClient();
  const {
    data: { user },
    error: authError,
  } = await authClient.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "Sign in to save selected results." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "The selection payload is invalid." }, { status: 400 });
  }

  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "The selection payload is invalid." }, { status: 400 });
  }
  const payload = body as Record<string, unknown>;
  const courseId = typeof payload.courseId === "string" ? payload.courseId : "";
  const offeringId = typeof payload.offeringId === "string" ? payload.offeringId : null;
  const targetRole =
    typeof payload.targetRole === "string"
      ? normalizeTargetRole(payload.targetRole)
      : "";
  // The model is set on the server. A value sent by the browser is not trusted.
  const model = getAiModel();
  const projectTitle = typeof payload.projectTitle === "string" ? payload.projectTitle.trim() : "";
  const bulletEvidence = typeof payload.bulletEvidence === "string" ? payload.bulletEvidence : "";
  const selectedSkills = Array.isArray(payload.skills) ? payload.skills : [];
  const bulletOriginals = Array.isArray(payload.bulletOriginals) ? payload.bulletOriginals : [];
  const selectedBulletEntries = Array.isArray(payload.bullets)
    ? payload.bullets.flatMap((bullet: unknown, index: number) => {
        if (typeof bullet !== "string" || !bullet.trim() || bullet.length > 1200) return [];
        const original: unknown = bulletOriginals[index];
        return [{
          text: bullet,
          originalText:
            typeof original === "string" && original.trim() && original.length <= 1200
              ? original.trim()
              : null,
        }];
      })
    : [];
  const selectedBullets = selectedBulletEntries.map((entry) => entry.text);
  const shareSelectedItems = payload.shareSelectedItems === true;

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(courseId)) {
    return NextResponse.json({ error: "Choose a valid course." }, { status: 400 });
  }
  if (offeringId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(offeringId)) {
    return NextResponse.json({ error: "Choose a valid course offering." }, { status: 400 });
  }
  const targetRoleError = targetRole ? getTargetRoleError(targetRole) : "";
  if (targetRoleError) {
    return NextResponse.json({ error: targetRoleError }, { status: 400 });
  }
  if (projectTitle.length > 160 || bulletEvidence.length > 4000) {
    return NextResponse.json({ error: "Project details are too long." }, { status: 400 });
  }
  const storedTargetRole = targetRole || "General software role";
  if (
    selectedSkills.length > 12 ||
    !selectedSkills.every(isSelectedSkill) ||
    selectedBullets.length > 5 ||
    selectedSkills.length + selectedBullets.length === 0
  ) {
    return NextResponse.json({ error: "Select at least one valid skill or resume bullet." }, { status: 400 });
  }

  const admin = getSupabase();
  const { data: course, error: courseError } = await admin
    .from("courses")
    .select("course_code, title")
    .eq("id", courseId)
    .maybeSingle();
  if (courseError || !course) {
    return NextResponse.json({ error: "Course not found." }, { status: 404 });
  }

  let syllabusId: string | null = null;
  if (offeringId) {
    const { data: offering, error: offeringError } = await admin
      .from("course_offerings")
      .select("id")
      .eq("id", offeringId)
      .eq("course_id", courseId)
      .maybeSingle();
    if (offeringError || !offering) {
      return NextResponse.json(
        { error: offeringError?.message ?? "The offering does not belong to this course." },
        { status: 400 },
      );
    }
    const { data: syllabus, error: syllabusError } = await admin
      .from("syllabi")
      .select("id")
      .eq("offering_id", offeringId)
      .limit(1)
      .maybeSingle();
    if (syllabusError) {
      return NextResponse.json({ error: syllabusError.message }, { status: 500 });
    }
    syllabusId = syllabus?.id ?? null;
  }

  if (shareSelectedItems && selectedSkills.length) {
    const { data: existingSkills, error: existingSkillsError } = await admin
      .from("course_skills")
      .select("skill_name, source_reference")
      .eq("course_id", courseId)
      .eq("source_type", "student_verified");
    if (existingSkillsError) {
      return NextResponse.json({ error: existingSkillsError.message }, { status: 500 });
    }

    const existingKeys = new Set(
      (existingSkills ?? []).map((skill) =>
        `${skill.source_reference ?? ""}|${skill.skill_name.trim().toLowerCase()}`,
      ),
    );
    const skillsToInsert = (selectedSkills as SelectedSkill[])
      .map((skill) => ({
        course_id: courseId,
        skill_name: skill.name.trim(),
        source_type: "student_verified",
        source_reference: `ai-syllabus:${skill.category.trim()}`,
        evidence: skill.evidence.trim() || null,
        syllabus_id: syllabusId,
      }))
      .filter((skill) =>
        !existingKeys.has(
          `${skill.source_reference}|${skill.skill_name.toLowerCase()}`,
        ),
      );

    if (skillsToInsert.length) {
      const { error } = await admin.from("course_skills").insert(skillsToInsert);
      if (error) {
        return NextResponse.json({ error: `Could not save selected skills: ${error.message}` }, { status: 500 });
      }
    }
  }

  const selectedItems = [
    ...(selectedSkills as SelectedSkill[]).map((skill) => ({
      itemType: "skill" as const,
      text: skill.name.trim(),
      category: skill.category.trim(),
      evidence: skill.evidence.trim() || null,
      originalText:
        skill.originalName?.trim() && skill.originalName.trim() !== skill.name.trim()
          ? skill.originalName.trim()
          : null,
    })),
    ...selectedBulletEntries.map(({ text: bullet, originalText }) => ({
      itemType: "resume_bullet" as const,
      text: bullet.trim(),
      originalText: originalText && originalText !== bullet.trim() ? originalText : null,
      category: projectTitle || null,
      // Private contribution notes support the user's own saved draft. When
      // the user shares bullets publicly, expose the bullet and project title
      // only; never publish their private confirmation notes.
      evidence: !shareSelectedItems && bulletEvidence ? bulletEvidence : null,
    })),
  ];

  const { data: existingGenerations, error: existingGenerationsError } = await admin
    .from("ai_generations")
    .select("id, item_type, generated_text, category")
    .eq("user_id", user.id)
    .eq("course_id", courseId)
    .eq("target_role", storedTargetRole);
  if (existingGenerationsError) {
    return NextResponse.json({ error: existingGenerationsError.message }, { status: 500 });
  }

  const existingItemKeys = new Set(
    (existingGenerations ?? [])
      .filter((item) => typeof item.generated_text === "string")
      .map((item) =>
        `${item.item_type}|${item.category ?? ""}|${item.generated_text.trim().toLowerCase()}`,
      ),
  );
  const selectedItemKeys = new Set(
    selectedItems.map(
      (item) =>
        `${item.itemType}|${item.category ?? ""}|${item.text.toLowerCase()}`,
    ),
  );
  const previouslySavedIds = (existingGenerations ?? [])
    .filter(
      (item) =>
        typeof item.generated_text === "string" &&
        selectedItemKeys.has(
          `${item.item_type}|${item.category ?? ""}|${item.generated_text.trim().toLowerCase()}`,
        ),
    )
    .map((item) => item.id);
  const previouslySavedBulletIds = (existingGenerations ?? [])
    .filter(
      (item) => item.item_type === "resume_bullet" &&
        typeof item.generated_text === "string" &&
        selectedItemKeys.has(
          `${item.item_type}|${item.category ?? ""}|${item.generated_text.trim().toLowerCase()}`,
        ),
    )
    .map((item) => item.id);

  if (shareSelectedItems && previouslySavedBulletIds.length) {
    const { error } = await admin
      .from("ai_generations")
      .update({ evidence: null })
      .in("id", previouslySavedBulletIds);
    if (error) {
      return NextResponse.json({ error: `Could not remove private project notes before sharing: ${error.message}` }, { status: 500 });
    }
  }
  if (shareSelectedItems && previouslySavedIds.length) {
    const { error } = await admin
      .from("ai_generations")
      .update({ is_public: true })
      .in("id", previouslySavedIds);
    if (error) {
      return NextResponse.json({ error: `Could not share selected items: ${error.message}` }, { status: 500 });
    }
  }

  const itemsToInsert = selectedItems.filter(
    (item) =>
      !existingItemKeys.has(
        `${item.itemType}|${item.category ?? ""}|${item.text.toLowerCase()}`,
      ),
  );

  if (itemsToInsert.length) {
    const rows = itemsToInsert.map((item) => ({
        user_id: user.id,
        course_id: courseId,
        offering_id: offeringId,
        target_role: storedTargetRole,
        prompt: item.itemType === "resume_bullet" && projectTitle
          ? `User-confirmed project draft: ${projectTitle}`
          : `User-curated syllabus analysis for ${course.course_code} ${course.title}`,
        item_type: item.itemType,
        generated_text: item.text,
        category: item.category,
        evidence: item.evidence,
        model_name: model,
        is_public: shareSelectedItems,
        original_text: item.originalText,
      }));
    let { error } = await admin.from("ai_generations").insert(rows);
    if (error && isMissingOriginalTextColumn(error)) {
      // The original_text migration has not been applied yet. Save the
      // student's wording without the AI original rather than failing.
      ({ error } = await admin
        .from("ai_generations")
        .insert(rows.map(({ original_text: _unused, ...row }) => row)));
    }
    if (error) {
      return NextResponse.json({ error: `Could not save selected items: ${error.message}` }, { status: 500 });
    }
  }

  const insertedBullets = itemsToInsert.filter(
    (item) => item.itemType === "resume_bullet",
  ).length;
  const insertedGeneratedSkills = itemsToInsert.filter(
    (item) => item.itemType === "skill",
  ).length;

  return NextResponse.json({
    insertedSkills: insertedGeneratedSkills,
    insertedBullets,
    sharedItems: shareSelectedItems ? itemsToInsert.length : 0,
  });
}
