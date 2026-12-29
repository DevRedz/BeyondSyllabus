import { NextResponse, type NextRequest } from "next/server";
import { getSupabase } from "../../../../../lib/supabase";
import { createClient } from "../../../../../lib/supabase/server";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ itemId: string }> }) {
  const { itemId } = await params;
  if (request.headers.get("origin") !== request.nextUrl.origin) {
    return NextResponse.json({ error: "Request origin could not be verified." }, { status: 403 });
  }
  if (!UUID_PATTERN.test(itemId)) {
    return NextResponse.json({ error: "Choose a valid saved item." }, { status: 400 });
  }
  const authClient = await createClient();
  const { data: { user }, error: authError } = await authClient.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Sign in to remove saved items." }, { status: 401 });

  const { data, error } = await getSupabase()
    .from("ai_generations")
    .delete()
    .eq("id", itemId)
    .eq("user_id", user.id)
    .in("item_type", ["skill", "resume_bullet"])
    .select("id, item_type")
    .maybeSingle();
  if (error) return NextResponse.json({ error: `Could not remove the saved item: ${error.message}` }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Saved item not found." }, { status: 404 });
  return NextResponse.json({ deleted: data.item_type });
}

const MAX_TEXT_LENGTH = { skill: 160, resume_bullet: 1200 } as const;

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ itemId: string }> }) {
  const { itemId } = await params;
  if (request.headers.get("origin") !== request.nextUrl.origin) {
    return NextResponse.json({ error: "Request origin could not be verified." }, { status: 403 });
  }
  if (!UUID_PATTERN.test(itemId)) {
    return NextResponse.json({ error: "Choose a valid saved item." }, { status: 400 });
  }
  const authClient = await createClient();
  const { data: { user }, error: authError } = await authClient.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Sign in to edit saved items." }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "The edit payload is invalid." }, { status: 400 });
  }
  const rawText = body && typeof body === "object" ? (body as Record<string, unknown>).text : undefined;
  const text = typeof rawText === "string" ? rawText.trim() : "";
  if (!text) return NextResponse.json({ error: "The text can’t be empty." }, { status: 400 });

  const admin = getSupabase();
  const { data: item, error: loadError } = await admin
    .from("ai_generations")
    .select("id, item_type, generated_text")
    .eq("id", itemId)
    .eq("user_id", user.id)
    .in("item_type", ["skill", "resume_bullet"])
    .maybeSingle();
  if (loadError) return NextResponse.json({ error: "Could not load the saved item." }, { status: 500 });
  if (!item) return NextResponse.json({ error: "Saved item not found." }, { status: 404 });

  const itemType = item.item_type as keyof typeof MAX_TEXT_LENGTH;
  if (text.length > MAX_TEXT_LENGTH[itemType]) {
    return NextResponse.json(
      { error: `Keep this ${itemType === "skill" ? "skill" : "bullet"} under ${MAX_TEXT_LENGTH[itemType]} characters.` },
      { status: 400 },
    );
  }
  if (text === item.generated_text) return NextResponse.json({ text });

  // Remember the AI's wording the first time the student changes it. If the
  // original_text migration has not been applied, skip this and keep editing.
  if (item.generated_text) {
    await admin
      .from("ai_generations")
      .update({ original_text: item.generated_text })
      .eq("id", item.id)
      .is("original_text", null);
  }

  const { error: updateError } = await admin
    .from("ai_generations")
    .update({ generated_text: text })
    .eq("id", item.id)
    .eq("user_id", user.id);
  if (updateError) return NextResponse.json({ error: "Could not save your edit." }, { status: 500 });
  return NextResponse.json({ text });
}
