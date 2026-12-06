import { randomUUID } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { z } from "zod";
import { fileTypeFromBuffer } from "file-type";

const BUCKET = "knowledge-documents";
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

const ALLOWED_TYPES: Record<string, string> = {
  ".pdf": "application/pdf",
  ".txt": "text/plain",
  ".md": "text/markdown",
  ".markdown": "text/markdown",
};

const deleteSchema = z.object({
  id: z.string().uuid(),
});

export async function GET() {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return Response.json(
        { error: "You must be signed in to view documents." },
        { status: 401 },
      );
    }

    const { data: documents, error: queryError } = await supabase
      .from("documents")
      .select("id, filename, mime_type, status, created_at")
      .eq("owner_id", user.id)
      .order("created_at", { ascending: false })
      .limit(100);

    if (queryError) {
      console.error("Failed to fetch documents:", queryError);

      return Response.json(
        { error: "Could not load documents. Please try again." },
        { status: 500 },
      );
    }

    return Response.json({ documents });
  } catch (error) {
    console.error("Unexpected document listing error:", error);

    return Response.json(
      { error: "An unexpected error occurred. Please try again." },
      { status: 500 },
    );
  }
}

function getExtension(filename: string) {
  const lastDot = filename.lastIndexOf(".");
  return lastDot >= 0 ? filename.slice(lastDot).toLowerCase() : "";
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();

    // Confirm the request belongs to a signed-in user.
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return Response.json(
        { error: "You must be signed in to upload documents." },
        { status: 401 },
      );
    }

    let formData: FormData;

    try {
      formData = await request.formData();
    } catch {
      return Response.json(
        { error: "Invalid upload request." },
        { status: 400 },
      );
    }

    const value = formData.get("file");

    if (
      !value ||
      typeof value === "string" ||
      typeof value.arrayBuffer !== "function"
    ) {
      return Response.json(
        { error: "Please select a file to upload." },
        { status: 400 },
      );
    }

    const file = value as File;
    const extension = getExtension(file.name);
    const expectedType = ALLOWED_TYPES[extension];

    if (!expectedType) {
      return Response.json(
        { error: "Only PDF, TXT, and Markdown files are supported." },
        { status: 415 },
      );
    }

    if (file.size === 0) {
      return Response.json(
        { error: "The selected file is empty." },
        { status: 400 },
      );
    }

    if (file.size > MAX_FILE_SIZE) {
      return Response.json(
        { error: "The maximum file size is 10 MB." },
        { status: 413 },
      );
    }

    // Reject a known, conflicting MIME type. Browsers may report
    // an empty MIME type, so the file extension is also checked.
    if (expectedType === "application/pdf") {
      const buffer = await file.arrayBuffer();
      const detectedType = await fileTypeFromBuffer(new Uint8Array(buffer));

      if (detectedType?.mime !== "application/pdf") {
        return Response.json(
          { error: "The uploaded file is not a valid PDF." },
          { status: 415 },
        );
      }
    }
    const acceptedTypes =
      extension === ".md" || extension === ".markdown"
        ? ["text/markdown", "text/plain"]
        : [expectedType];

    if (file.type && !acceptedTypes.includes(file.type)) {
      return Response.json(
        { error: "The file type does not match its extension." },
        { status: 415 },
      );
    }

    // Use a generated storage name, not the user-supplied filename.
    const storagePath = `${user.id}/${randomUUID()}${extension}`;

    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(storagePath, file, {
        contentType: expectedType,
        upsert: false,
      });

    if (uploadError) {
      console.error("Document storage upload failed:", uploadError);

      return Response.json(
        { error: "Could not upload the document. Please try again." },
        { status: 502 },
      );
    }

    const { data: document, error: insertError } = await supabase
      .from("documents")
      .insert({
        owner_id: user.id,
        filename: file.name,
        storage_path: storagePath,
        mime_type: expectedType,
        status: "pending",
      })
      .select("id, filename, mime_type, status, created_at")
      .single();

    if (insertError) {
      console.error("Document database insert failed:", insertError);

      // Roll back the file upload if its database record fails.
      const { error: cleanupError } = await supabase.storage
        .from(BUCKET)
        .remove([storagePath]);

      if (cleanupError) {
        console.error("Uploaded file cleanup failed:", cleanupError);
      }

      return Response.json(
        { error: "The document could not be saved. Please try again." },
        { status: 500 },
      );
    }

    return Response.json({ document }, { status: 201 });
  } catch (error) {
    console.error("Unexpected document upload error:", error);

    return Response.json(
      { error: "An unexpected error occurred. Please try again." },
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

    const parsedBody = deleteSchema.safeParse(body);

    if (!parsedBody.success) {
      return Response.json(
        { error: "A valid document ID is required." },
        { status: 400 },
      );
    }

    const documentId = parsedBody.data.id;

    // Find only a document belonging to the current user.
    const { data: document, error: lookupError } = await supabase
      .from("documents")
      .select("id, storage_path")
      .eq("id", documentId)
      .eq("owner_id", user.id)
      .maybeSingle();

    if (lookupError) {
      console.error("Document lookup failed:", lookupError);

      return Response.json(
        { error: "Could not find the document." },
        { status: 500 },
      );
    }

    if (!document) {
      return Response.json({ error: "Document not found." }, { status: 404 });
    }

    // Delete the actual stored file through the Storage API.
    const { error: storageError } = await supabase.storage
      .from("knowledge-documents")
      .remove([document.storage_path]);

    if (storageError) {
      console.error("Document storage deletion failed:", storageError);

      return Response.json(
        { error: "Could not delete the stored file. Please try again." },
        { status: 502 },
      );
    }

    // Delete the database record only after Storage succeeds.
    const { data: deletedDocuments, error: deleteError } = await supabase
      .from("documents")
      .delete()
      .eq("id", document.id)
      .eq("owner_id", user.id)
      .select("id");

    if (deleteError || !deletedDocuments?.length) {
      console.error("Document database deletion failed:", deleteError);

      return Response.json(
        {
          error:
            "The file was removed, but its database record could not be deleted. Please retry.",
        },
        { status: 500 },
      );
    }

    return Response.json({ success: true, id: document.id });
  } catch (error) {
    console.error("Unexpected document deletion error:", error);

    return Response.json(
      { error: "An unexpected error occurred. Please try again." },
      { status: 500 },
    );
  }
}
