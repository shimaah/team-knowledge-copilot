import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const createConversationSchema = z.object({
  title: z.string().trim().min(1).max(200),
});

export async function GET() {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "You must be signed in." },
        { status: 401 },
      );
    }

    const { data, error } = await supabase
      .from("conversations")
      .select("id, title, created_at, updated_at")
      .eq("owner_id", user.id)
      .order("updated_at", { ascending: false })
      .limit(50);

    if (error) {
      console.error("Conversation retrieval failed:", error);

      return NextResponse.json(
        { error: "Could not retrieve conversations." },
        { status: 500 },
      );
    }

    return NextResponse.json({ conversations: data ?? [] });
  } catch (error) {
    console.error("Conversations API error:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "You must be signed in." },
        { status: 401 },
      );
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Please provide valid JSON." },
        { status: 400 },
      );
    }

    const validation = createConversationSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: "Please provide a valid conversation title." },
        { status: 400 },
      );
    }

    const { data, error } = await supabase
      .from("conversations")
      .insert({
        owner_id: user.id,
        title: validation.data.title,
      })
      .select("id, title, created_at, updated_at")
      .single();

    if (error) {
      console.error("Conversation creation failed:", error);

      return NextResponse.json(
        { error: "Could not create a conversation." },
        { status: 500 },
      );
    }

    return NextResponse.json({ conversation: data }, { status: 201 });
  } catch (error) {
    console.error("Conversation creation API error:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred." },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "You must be signed in." },
        { status: 401 },
      );
    }

    const { searchParams } = new URL(request.url);
    const conversationId = searchParams.get("id");

    const validation = z.string().uuid().safeParse(conversationId);

    if (!validation.success) {
      return NextResponse.json(
        { error: "Please provide a valid conversation ID." },
        { status: 400 },
      );
    }

    const { data, error } = await supabase
      .from("conversations")
      .delete()
      .eq("id", validation.data)
      .eq("owner_id", user.id)
      .select("id")
      .maybeSingle();

    if (error) {
      console.error("Conversation deletion failed:", error);

      return NextResponse.json(
        { error: "Could not delete the conversation." },
        { status: 500 },
      );
    }

    if (!data) {
      return NextResponse.json(
        { error: "Conversation not found." },
        { status: 404 },
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Conversation deletion API error:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred." },
      { status: 500 },
    );
  }
}
