import { GeminiEmbeddingProvider } from "@/lib/embeddings/gemini-provider";
import { createClient } from "@/lib/supabase/server";
import {
  chunkDocumentText,
  extractDocumentText,
} from "@/lib/documents/processing";

const BUCKET = "knowledge-documents";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return Response.json(
        { error: "You must be signed in." },
        { status: 401 },
      );
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return Response.json({ error: "Invalid request body." }, { status: 400 });
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return Response.json({ error: "Invalid request body." }, { status: 400 });
    }

    const documentId = (body as { documentId?: unknown }).documentId;

    if (
      typeof documentId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        documentId,
      )
    ) {
      return Response.json(
        { error: "A valid document ID is required." },
        { status: 400 },
      );
    }

    const { data: document, error: lookupError } = await supabase
      .from("documents")
      .select("id, filename, storage_path, mime_type, status")
      .eq("id", documentId)
      .eq("owner_id", user.id)
      .maybeSingle();

    if (lookupError) {
      console.error("Document lookup failed:", lookupError);

      return Response.json(
        { error: "Could not load the document." },
        { status: 500 },
      );
    }

    if (!document) {
      return Response.json({ error: "Document not found." }, { status: 404 });
    }

    if (!["pending", "failed"].includes(document.status)) {
      return Response.json(
        { error: "This document is already being processed or is ready." },
        { status: 409 },
      );
    }

    // Claim the document so another request cannot process it
    // at the same time.
    const { data: claimed, error: claimError } = await supabase
      .from("documents")
      .update({
        status: "processing",
        error_message: null,
      })
      .eq("id", document.id)
      .eq("owner_id", user.id)
      .in("status", ["pending", "failed"])
      .select("id")
      .maybeSingle();

    if (claimError || !claimed) {
      if (claimError) {
        console.error("Could not claim document:", claimError);
      }

      return Response.json(
        { error: "The document could not be started. Please retry." },
        { status: 409 },
      );
    }

    try {
      const { data: file, error: downloadError } = await supabase.storage
        .from(BUCKET)
        .download(document.storage_path);

      if (downloadError || !file) {
        throw new Error("Could not download the stored document.");
      }

      const buffer = await file.arrayBuffer();

      const text = await extractDocumentText(
        document.filename,
        document.mime_type,
        buffer,
      );

      const chunks = chunkDocumentText(text);

      if (chunks.length === 0) {
        throw new Error("No readable text could be extracted.");
      }

      // Remove previous chunks if this is a retry.
      const { error: removeChunksError } = await supabase
        .from("document_chunks")
        .delete()
        .eq("document_id", document.id)
        .eq("owner_id", user.id);

      if (removeChunksError) {
        throw new Error("Could not prepare document chunks.");
      }

      const embeddingProvider = new GeminiEmbeddingProvider();

      const embeddings = await embeddingProvider.embedMany(
        chunks.map((chunk) => chunk.content),
        "RETRIEVAL_DOCUMENT",
      );

      const rows = chunks.map((chunk, index) => ({
        document_id: document.id,
        owner_id: user.id,
        chunk_index: chunk.chunkIndex,
        content: chunk.content,
        embedding: embeddings[index],
        page_number: null,
        metadata: {},
      }));

      const { error: insertChunksError } = await supabase
        .from("document_chunks")
        .insert(rows);

      if (insertChunksError) {
        console.error("Chunk insertion failed:", insertChunksError);
        throw new Error("Could not save extracted text and embeddings.");
      }

      const { error: readyError } = await supabase
        .from("documents")
        .update({
          status: "ready",
          error_message: null,
        })
        .eq("id", document.id)
        .eq("owner_id", user.id);

      if (readyError) {
        console.error("Document status update failed:", readyError);
        throw new Error("Could not finish document processing.");
      }

      return Response.json(
        {
          documentId: document.id,
          status: "ready",
          chunkCount: chunks.length,
        },
        { status: 200 },
      );
    } catch (processingError) {
      const message = "Document processing failed. Please try again.";

      console.error("Document processing failed:", processingError);

      const { error: statusError } = await supabase
        .from("documents")
        .update({
          status: "failed",
          error_message: message,
        })
        .eq("id", document.id)
        .eq("owner_id", user.id);

      if (statusError) {
        console.error("Could not update failure status:", statusError);
      }

      return Response.json(
        { error: message, status: "failed" },
        { status: 422 },
      );
    }
  } catch (error) {
    console.error("Unexpected processing route error:", error);

    return Response.json(
      { error: "An unexpected error occurred. Please try again." },
      { status: 500 },
    );
  }
}
