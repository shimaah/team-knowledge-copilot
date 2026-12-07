import { NextResponse, connection } from "next/server";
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
  await connection();
  const startedAt = performance.now();

  try {
    const supabase = await createClient();
    const clientCreatedAt = performance.now();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    const authenticatedAt = performance.now();

    if (authError || !user) {
      return NextResponse.json(
        { error: "You must be signed in." },
        { status: 401 },
      );
    }

    const { searchParams } = new URL(request.url);
    const conversationId = searchParams.get("conversationId");

    if (
      !conversationId ||
      !z.string().uuid().safeParse(conversationId).success
    ) {
      return NextResponse.json(
        { error: "A valid conversation ID is required." },
        { status: 400 },
      );
    }

    const { data, error } = await supabase
      .from("messages")
      .select("id, role, content, citations, created_at")
      .eq("owner_id", user.id)
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: true });

    const queryFinishedAt = performance.now();

    console.info("Message retrieval performance:", {
      clientCreationMs: Math.round(clientCreatedAt - startedAt),
      authenticationMs: Math.round(authenticatedAt - clientCreatedAt),
      databaseQueryMs: Math.round(queryFinishedAt - authenticatedAt),
      totalMs: Math.round(queryFinishedAt - startedAt),
      messageCount: data?.length ?? 0,
    });

    if (error) {
      console.error("Message retrieval failed:", error);

      return NextResponse.json(
        { error: "Could not retrieve messages." },
        { status: 500 },
      );
    }

    return NextResponse.json({ messages: data ?? [] });
  } catch (error) {
    console.error("Messages API error:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    await connection();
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

    const body = await request.json();
    const validation = messageSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { error: "Please provide valid message details." },
        { status: 400 },
      );
    }

    const { conversationId, role, content, citations } = validation.data;

    if (citations.length > 0) {
      const chunkIds = citations.map((citation) => citation.chunkId);
      const documentIds = citations.map((citation) => citation.documentId);

      const { data: validChunks, error: citationError } = await supabase
        .from("document_chunks")
        .select("id, document_id")
        .eq("owner_id", user.id)
        .in("id", chunkIds)
        .in("document_id", documentIds);

      if (citationError) {
        console.error("Citation ownership check failed:", citationError);

        return NextResponse.json(
          { error: "Could not verify message citations." },
          { status: 500 },
        );
      }

      const validChunkPairs = new Set(
        (validChunks ?? []).map((chunk) => `${chunk.id}:${chunk.document_id}`),
      );

      const allCitationsValid = citations.every((citation) =>
        validChunkPairs.has(`${citation.chunkId}:${citation.documentId}`),
      );

      if (!allCitationsValid) {
        return NextResponse.json(
          { error: "One or more citations are invalid." },
          { status: 400 },
        );
      }
      const { data: validDocuments, error: documentError } = await supabase
        .from("documents")
        .select("id, filename")
        .eq("owner_id", user.id)
        .in("id", documentIds);

      if (documentError) {
        console.error("Citation document verification failed:", documentError);

        return NextResponse.json(
          { error: "Could not verify citation documents." },
          { status: 500 },
        );
      }

      const filenameByDocumentId = new Map(
        (validDocuments ?? []).map((document) => [
          document.id,
          document.filename,
        ]),
      );

      const allFilenamesValid = citations.every(
        (citation) =>
          filenameByDocumentId.get(citation.documentId) === citation.filename,
      );

      if (!allFilenamesValid) {
        return NextResponse.json(
          { error: "One or more citation filenames are invalid." },
          { status: 400 },
        );
      }
    }

    const { data: conversation, error: conversationError } = await supabase
      .from("conversations")
      .select("id")
      .eq("id", conversationId)
      .eq("owner_id", user.id)
      .maybeSingle();

    if (conversationError) {
      console.error("Conversation ownership check failed:", conversationError);

      return NextResponse.json(
        { error: "Could not verify the conversation." },
        { status: 500 },
      );
    }

    if (!conversation) {
      return NextResponse.json(
        { error: "Conversation not found." },
        { status: 404 },
      );
    }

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
        { status: 500 },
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
      { status: 500 },
    );
  }
}
