import "pdf-parse/worker";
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
  buffer: ArrayBuffer,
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
    throw new Error("No readable text was found in this document.");
  }

  if (normalizedText.length > MAX_EXTRACTED_CHARACTERS) {
    throw new Error(
      "The extracted document text exceeds the processing limit.",
    );
  }

  return normalizedText;
}

export function chunkDocumentText(text: string): TextChunk[] {
  const normalizedText = text.trim();
  if (!normalizedText) return [];

  const sectionHeadingPattern =
    /^(SKILLS|TOOLS|LANGUAGES|ABOUT ME|EXPERIENCE|EDUCATION|CERTIFICATIONS|PROJECTS|SUMMARY|OBJECTIVE)$/i;

  const lines = normalizedText.split("\n");
  const sections: string[] = [];
  let currentSection: string[] = [];

  for (const line of lines) {
    if (sectionHeadingPattern.test(line.trim()) && currentSection.length > 0) {
      sections.push(currentSection.join("\n").trim());
      currentSection = [];
    }

    currentSection.push(line);
  }

  if (currentSection.length > 0) {
    sections.push(currentSection.join("\n").trim());
  }

  const chunks: TextChunk[] = [];

  for (const section of sections) {
    let start = 0;

    while (start < section.length) {
      let end = Math.min(start + CHUNK_SIZE, section.length);

      if (end < section.length) {
        const boundary = section.lastIndexOf(" ", end);

        if (boundary > start + CHUNK_SIZE * 0.7) {
          end = boundary;
        }
      }

      const content = section.slice(start, end).trim();

      if (content) {
        chunks.push({
          chunkIndex: chunks.length,
          content,
        });
      }

      if (end >= section.length) break;

      start = Math.max(end - CHUNK_OVERLAP, start + 1);
    }
  }

  return chunks;
}
