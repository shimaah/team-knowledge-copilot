
import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const citationSchema = z.object({
  documentId: z.string().uuid(),
  filename: z.string(),
  chunkId: z.string().uuid(),
  chunkIndex: z.number().int().nonnegative(),
});

const messageSchema = z.object({
  conversationId: z.string().uuid(),
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(20000),
  citations: z.array(citationSchema).optional().default([]),
});

export async function GET(request: Request) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "You must be signed in." },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const conversationId = searchParams.get("conversationId");

    if (!conversationId || !z.string().uuid().safeParse(conversationId).success) {
      return NextResponse.json(
        { error: "A valid conversation ID is required." },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from("messages")
      .select("id, role, content, citations, created_at")
      .eq("owner_id", user.id)
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: true });

    if (error) {
      console.error("Message retrieval failed:", error);

      return NextResponse.json(
        { error: "Could not retrieve messages." },
        { status: 500 }
      );
    }

    return NextResponse.json({ messages: data ?? [] });
  } catch (error) {
    console.error("Messages API error:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred." },
      { status: 500 }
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
        { status: 401 }
      );
    }

    const body = await request.json();
    const validation = messageSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: "Please provide valid message details." },
        { status: 400 }
      );
    }

    const { conversationId, role, content, citations } = validation.data;

    const { data, error } = await supabase
      .from("messages")
      .insert({
        conversation_id: conversationId,
        owner_id: user.id,
        role,
        content,
        citations,
      })
      .select("id, role, content, citations, created_at")
      .single();

    if (error) {
      console.error("Message creation failed:", error);

      return NextResponse.json(
        { error: "Could not save the message." },
        { status: 500 }
      );
    }

    const { error: updateError } = await supabase
      .from("conversations")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", conversationId)
      .eq("owner_id", user.id);

    if (updateError) {
      console.error("Conversation timestamp update failed:", updateError);
    }

    return NextResponse.json({ message: data }, { status: 201 });
  } catch (error) {
    console.error("Message creation API error:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred." },
      { status: 500 }
    );
  }
}
