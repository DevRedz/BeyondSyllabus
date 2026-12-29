import type { Metadata } from "next";
import ResumeBuilder, { type ResumeItem } from "../components/resume-builder";
import { isRecoverableAuthSessionError } from "../lib/supabase/auth-errors";
import { getSupabase } from "../lib/supabase";
import { createClient } from "../lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Resume Builder | Beyond Syllabus",
  description: "Build a resume from your saved course skills and projects.",
};

type CourseRelation = {
  course_code: string;
  title: string;
} | Array<{
  course_code: string;
  title: string;
}>;

type OfferingRelation = { year: number; semester: string } | Array<{ year: number; semester: string }> | null;

type SavedItemRow = {
  id: string;
  course_id: string;
  item_type: "skill" | "resume_bullet";
  generated_text: string | null;
  category: string | null;
  evidence: string | null;
  resume_section: "skills" | "projects" | null;
  resume_position: number | null;
  is_public: boolean | null;
  created_at: string;
  courses: CourseRelation;
  course_offerings: OfferingRelation;
};

function getCourse(course: CourseRelation) {
  return Array.isArray(course) ? course[0] : course;
}

function getTerm(offering: OfferingRelation) {
  const row = Array.isArray(offering) ? offering[0] : offering;
  return row ? `${row.semester} ${row.year}` : null;
}

function getDisplayName(user: { email?: string; user_metadata?: unknown }) {
  const metadata = (user.user_metadata ?? {}) as Record<string, unknown>;
  return (
    [metadata.full_name, metadata.name, metadata.display_name].find(
      (value): value is string =>
        typeof value === "string" && value.trim().length > 0,
    ) ??
    user.email?.split("@")[0] ??
    "Your name"
  );
}

export default async function ResumePage({
  searchParams,
}: {
  searchParams: Promise<{ auth_error?: string }>;
}) {
  const authClient = await createClient();
  const {
    data: { user },
    error: authError,
  } = await authClient.auth.getUser();

  if (authError && !isRecoverableAuthSessionError(authError)) {
    throw new Error(`Unable to verify the current user: ${authError.message}`);
  }
  const currentUser = authError ? null : user;

  let items: ResumeItem[] = [];
  let loadError = "";
  if (currentUser) {
    const { data, error } = await getSupabase()
      .from("ai_generations")
      .select("id, course_id, item_type, generated_text, category, evidence, resume_section, resume_position, is_public, created_at, courses!inner(course_code, title), course_offerings(year, semester)")
      .eq("user_id", currentUser.id)
      .in("item_type", ["skill", "resume_bullet"])
      .not("generated_text", "is", null)
      .order("created_at", { ascending: true });

    if (error) {
      loadError = `Could not load your saved items: ${error.message}`;
    } else {
      items = ((data ?? []) as SavedItemRow[]).flatMap((row) => {
        if (!row.generated_text?.trim()) return [];
        const course = getCourse(row.courses);
        if (!course) return [];
        return [{
          id: row.id,
          courseId: row.course_id,
          courseCode: course.course_code,
          courseTitle: course.title,
          itemType: row.item_type,
          text: row.generated_text,
          category: row.category,
          evidence: row.evidence,
          term: getTerm(row.course_offerings),
          resumeSection: row.resume_section,
          resumePosition: row.resume_position,
          isPublic: row.is_public === true,
          createdAt: row.created_at,
        }];
      });
    }
  }

  return (
    <ResumeBuilder
      items={items}
      isSignedIn={Boolean(currentUser)}
      displayName={currentUser ? getDisplayName(currentUser) : "Your name"}
      email={currentUser?.email ?? ""}
      authError={Boolean((await searchParams).auth_error)}
      loadError={loadError}
    />
  );
}
