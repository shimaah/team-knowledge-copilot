
import { PDFParse } from "pdf-parse";

const MAX_EXTRACTED_CHARACTERS = 500_000;
const CHUNK_SIZE = 1_200;
const CHUNK_OVERLAP = 200;

export type TextChunk = {
  chunkIndex: number;
  content: string;
};

export async function extractDocumentText(
  filename: string,
  mimeType: string,
  buffer: ArrayBuffer
): Promise<string> {
  const extension = filename.includes(".")
    ? filename.slice(filename.lastIndexOf(".")).toLowerCase()
    : "";

  let text: string;

  if (extension === ".pdf" && mimeType === "application/pdf") {
    const parser = new PDFParse({
      data: new Uint8Array(buffer),
    });

    try {
      const result = await parser.getText();
      text = result.text;
    } finally {
      await parser.destroy();
    }
  } else if (
    [".txt", ".md", ".markdown"].includes(extension) &&
    ["text/plain", "text/markdown"].includes(mimeType)
  ) {
    text = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } else {
    throw new Error("Unsupported document format.");
  }

  const normalizedText = text
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (!normalizedText) {
    throw new Error(
      "No readable text was found in this document."
    );
  }

  if (normalizedText.length > MAX_EXTRACTED_CHARACTERS) {
    throw new Error(
      "The extracted document text exceeds the processing limit."
    );
  }

  return normalizedText;
}

export function chunkDocumentText(text: string): TextChunk[] {
  const normalizedText = text.trim();

  if (!normalizedText) {
    return [];
  }

  const chunks: TextChunk[] = [];
  let start = 0;

  while (start < normalizedText.length) {
    let end = Math.min(
      start + CHUNK_SIZE,
      normalizedText.length
    );

    if (end < normalizedText.length) {
      const boundary = normalizedText.lastIndexOf(" ", end);

      // Avoid creating very short chunks just to find a word boundary.
      if (boundary > start + CHUNK_SIZE * 0.7) {
        end = boundary;
      }
    }

    const content = normalizedText.slice(start, end).trim();

    if (content) {
      chunks.push({
        chunkIndex: chunks.length,
        content,
      });
    }

    if (end >= normalizedText.length) {
      break;
    }

    start = Math.max(end - CHUNK_OVERLAP, start + 1);
  }

  return chunks;
}
