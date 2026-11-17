import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { tokenize, rankChunks } from "@/lib/search/retrieval";

const searchSchema = z.object({
    query: z.string().trim().min(1).max(2000),
    conversationId: z.string().uuid().optional(),
  });

const PROMPT_VERSION = "keyword-search-v1";

export async function POST(request: Request) {
  const startedAt = Date.now();

  try {
    const supabase = await createClient();

    const {
        data: { user: authenticatedUser },
        error: authError,
      } = await supabase.auth.getUser();
      
      if (authError || !authenticatedUser) {
        return NextResponse.json(
          { error: "You must be signed in to search." },
          { status: 401 }
        );
      }
      
      const userId = authenticatedUser.id;
   
    async function logInteraction({
      outcome,
      contextRefs = [],
      errorCode = null,
      conversationId = null,
    }: {
      outcome: "success" | "abstained" | "error";
      contextRefs?: {
        document_id: string;
        chunk_id: string;
        chunk_index: number;
      }[];
      errorCode?: string | null;
      conversationId?: string | null;
    }) {
      try {
        const { error } = await supabase
          .from("ai_interaction_logs")
          .insert({
            owner_id: userId,
            prompt_version: PROMPT_VERSION,
            model: "keyword-search",
            input_context_refs: contextRefs,
            outcome,
            latency_ms: Date.now() - startedAt,
            token_usage: {},
            error_code: errorCode,
            conversation_id: conversationId ?? null
          });

        if (error) {
          console.error("Interaction logging failed:", error);
        }
      } catch (loggingError) {
        console.error("Interaction logging exception:", loggingError);
      }
    }

    let body: unknown;

try {
  body = await request.json();
} catch {
  await logInteraction({
    outcome: "error",
    errorCode: "INVALID_JSON",
  });

  return NextResponse.json(
    { error: "Please provide a valid JSON request." },
    { status: 400 }
  );
}
    const validation = searchSchema.safeParse(body);

    if (!validation.success) {
        await logInteraction({
          outcome: "error",
          errorCode: "INVALID_SEARCH_INPUT",
        });
      
        return NextResponse.json(
          { error: "Please provide a valid search query." },
          { status: 400 }
        );
      }
    const conversationId = validation.data.conversationId ?? null;

    if (conversationId) {
        const { data: conversation, error: conversationError } = await supabase
          .from("conversations")
          .select("id")
          .eq("id", conversationId)
          .eq("owner_id", userId)
          .maybeSingle();
      
        if (conversationError) {
          console.error("Conversation ownership check failed:", conversationError);
      
          return NextResponse.json(
            { error: "Could not verify the conversation." },
            { status: 500 }
          );
        }
      
        if (!conversation) {
          return NextResponse.json(
            { error: "Conversation not found." },
            { status: 404 }
          );
        }
      }

    try {
      const queryTerms = [...new Set(tokenize(validation.data.query))];

      if (queryTerms.length === 0) {
        await logInteraction({ outcome: "abstained", conversationId: conversationId });

        return NextResponse.json({ results: [], count: 0 });
      }

      const { data: chunks, error: chunksError } = await supabase
        .from("document_chunks")
        .select("id, document_id, content, chunk_index")
        .eq("owner_id", userId)
        .limit(500);

      if (chunksError) {
        console.error("Document search failed:", chunksError);

        await logInteraction({
          outcome: "error",
          errorCode: "DOCUMENT_CHUNK_QUERY_FAILED",
          conversationId
        });

        return NextResponse.json(
          { error: "Could not search your documents." },
          { status: 500 }
        );
      }

      const documentIds = [
        ...new Set((chunks ?? []).map((chunk) => chunk.document_id)),
      ];

      if (documentIds.length === 0) {
        await logInteraction({ outcome: "abstained", conversationId: conversationId });

        return NextResponse.json({ results: [], count: 0 });
      }

      const { data: documents, error: documentsError } = await supabase
        .from("documents")
        .select("id, filename")
        .eq("owner_id", userId)
        .in("id", documentIds);

      if (documentsError) {
        console.error("Document lookup failed:", documentsError);

        await logInteraction({
          outcome: "error",
          errorCode: "DOCUMENT_LOOKUP_FAILED",
          conversationId: conversationId
        });

        return NextResponse.json(
          { error: "Could not retrieve document sources." },
          { status: 500 }
        );
      }

      const filenameById = new Map(
        (documents ?? []).map((document) => [
          document.id,
          document.filename,
        ])
      );

      const results = rankChunks(
        chunks ?? [],
        filenameById,
        validation.data.query
      );

      await logInteraction({
        outcome: results.length > 0 ? "success" : "abstained",
        contextRefs: results.map((result) => ({
          document_id: result.document_id,
          chunk_id: result.chunk_id,
          chunk_index: result.chunk_index,
        })),
        conversationId: conversationId
      });

      return NextResponse.json({
        results,
        count: results.length,
      });
    } catch (searchError) {
      console.error("Search operation failed:", searchError);

      await logInteraction({
        outcome: "error",
        errorCode: "SEARCH_OPERATION_FAILED",
        conversationId
      });

      return NextResponse.json(
        { error: "An unexpected error occurred during search." },
        { status: 500 }
      );
    }
  } catch (error) {
    console.error("Search API error:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred during search." },
      { status: 500 }
    );
  }
}
