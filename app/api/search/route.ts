import { generateAnswer } from "@/lib/ai/answer";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { GeminiEmbeddingProvider } from "@/lib/embeddings/gemini-provider";

const searchSchema = z.object({
  query: z.string().trim().min(1).max(2000),
  conversationId: z.string().uuid().optional(),
});

const PROMPT_VERSION = "semantic-search-v1";
const SIMILARITY_THRESHOLD = 0.62;
const MAX_RESULTS = 10;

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
        { status: 401 },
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
        const { error } = await supabase.from("ai_interaction_logs").insert({
          owner_id: userId,
          prompt_version: PROMPT_VERSION,
          model: "gemini-embedding-001",
          input_context_refs: contextRefs,
          outcome,
          latency_ms: Date.now() - startedAt,
          token_usage: {},
          error_code: errorCode,
          conversation_id: conversationId,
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
        { status: 400 },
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
        { status: 400 },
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
        console.error(
          "Conversation ownership check failed:",
          conversationError,
        );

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
    }

    try {
      const embeddingProvider = new GeminiEmbeddingProvider();

      const queryEmbedding = await embeddingProvider.embed(
        validation.data.query,
        "RETRIEVAL_QUERY",
      );

      const { data: results, error: searchError } = await supabase.rpc(
        "match_document_chunks",
        {
          query_embedding: queryEmbedding,
          match_threshold: SIMILARITY_THRESHOLD,
          match_count: MAX_RESULTS,
        },
      );

      if (searchError) {
        console.error("Semantic search failed:", searchError);

        await logInteraction({
          outcome: "error",
          errorCode: "SEMANTIC_SEARCH_FAILED",
          conversationId,
        });

        return NextResponse.json(
          { error: "Could not search your documents." },
          { status: 500 },
        );
      }

      type SearchResult = {
        chunk_id: string;
        document_id: string;
        filename: string;
        content: string;
        chunk_index: number;
        similarity: number;
      };

      const searchResults = (results ?? []) as SearchResult[];

      const answer =
        searchResults.length > 0
          ? await generateAnswer({
              question: validation.data.query,
              sources: searchResults.map((result) => ({
                filename: result.filename,
                content: result.content,
                chunk_index: result.chunk_index,
              })),
            })
          : "I couldn't find relevant information in your uploaded documents.";

      await logInteraction({
        outcome: searchResults.length > 0 ? "success" : "abstained",
        contextRefs: searchResults.map((result) => ({
          document_id: result.document_id,
          chunk_id: result.chunk_id,
          chunk_index: result.chunk_index,
        })),
        conversationId,
      });

      return NextResponse.json({
        answer,
        results: searchResults,
        count: searchResults.length,
      });
    } catch (searchError) {
      console.error("Search operation failed:", searchError);

      await logInteraction({
        outcome: "error",
        errorCode: "SEARCH_OPERATION_FAILED",
        conversationId,
      });

      return NextResponse.json(
        { error: "An unexpected error occurred during search." },
        { status: 500 },
      );
    }
  } catch (error) {
    console.error("Search API error:", error);

    return NextResponse.json(
      { error: "An unexpected error occurred during search." },
      { status: 500 },
    );
  }
}
