import { beforeEach, vi } from "vitest";
import { describe, expect, it } from "vitest";
import { chunkDocumentText, extractDocumentText } from "./processing";

const { getTextMock, destroyMock } = vi.hoisted(() => ({
  getTextMock: vi.fn(),
  destroyMock: vi.fn(),
}));

vi.mock("pdf-parse", () => ({
  PDFParse: vi.fn(function () {
    return {
      getText: getTextMock,
      destroy: destroyMock,
    };
  }),
}));

describe("chunkDocumentText", () => {
  it("uses the maximum chunk size when no suitable word boundary exists", () => {
    const text = "a".repeat(2500);

    const result = chunkDocumentText(text);

    expect(result.length).toBeGreaterThan(1);
    expect(result[0].content).toHaveLength(1200);
    expect(result.every((chunk) => chunk.content.length <= 1200)).toBe(true);
  });
  it("skips chunks that contain only whitespace", () => {
    const text = "start" + " ".repeat(3000) + "end";

    const result = chunkDocumentText(text);

    expect(result.length).toBeGreaterThan(0);
    expect(result.every((chunk) => chunk.content.length > 0)).toBe(true);
    expect(result.some((chunk) => chunk.content.includes("start"))).toBe(true);
    expect(result.some((chunk) => chunk.content.includes("end"))).toBe(true);
  });

  it("splits document text at section headings", () => {
    const text = [
      "Shimaa Hassan",
      "Frontend Developer",
      "SKILLS",
      "JavaScript TypeScript React Redux",
      "ABOUT ME",
      "Frontend developer with 8 years of experience.",
      "EXPERIENCE",
      "Senior Frontend Developer | Tree",
      "03 2025 – Present",
    ].join("\n");

    const result = chunkDocumentText(text);

    expect(result.length).toBeGreaterThan(1);

    const experienceChunk = result.find((chunk) =>
      chunk.content.includes("Senior Frontend Developer | Tree"),
    );

    expect(experienceChunk).toBeDefined();
    expect(experienceChunk?.content).toContain("EXPERIENCE");
  });

  it("keeps section headings with their corresponding content", () => {
    const text = [
      "SKILLS",
      "JavaScript TypeScript React Redux",
      "EXPERIENCE",
      "Senior Frontend Developer | Tree",
    ].join("\n");

    const result = chunkDocumentText(text);

    const experienceChunk = result.find((chunk) =>
      chunk.content.includes("Senior Frontend Developer | Tree"),
    );

    expect(experienceChunk?.content).toContain("EXPERIENCE");
  });

  it("returns no chunks for empty text", () => {
    expect(chunkDocumentText("   ")).toEqual([]);
  });

  it("creates one chunk for short text", () => {
    const result = chunkDocumentText("Annual leave policy");

    expect(result).toHaveLength(1);
    expect(result[0].content).toBe("Annual leave policy");
    expect(result[0].chunkIndex).toBe(0);
  });

  it("preserves all text across multiple chunks", () => {
    const text = Array.from({ length: 500 }, (_, index) => `word${index}`).join(
      " ",
    );

    const result = chunkDocumentText(text);
    const reconstructed = result.map((chunk) => chunk.content).join(" ");

    expect(result.length).toBeGreaterThan(1);

    for (const chunk of result) {
      expect(chunk.content.length).toBeLessThanOrEqual(1200);
    }

    for (const word of text.split(" ")) {
      expect(reconstructed).toContain(word);
    }
  });

  it("assigns sequential chunk indexes", () => {
    const text = "word ".repeat(1000);
    const result = chunkDocumentText(text);

    expect(result.map((chunk) => chunk.chunkIndex)).toEqual(
      result.map((_, index) => index),
    );
  });
});

describe("extractDocumentText", () => {
  beforeEach(() => {
    getTextMock.mockReset();
    destroyMock.mockReset();

    getTextMock.mockResolvedValue({
      text: "PDF document content",
    });

    destroyMock.mockResolvedValue(undefined);
  });
  it("extracts text from a PDF file and destroys the parser", async () => {
    const buffer = new TextEncoder().encode("fake PDF content")
      .buffer as ArrayBuffer;

    const result = await extractDocumentText(
      "policy.pdf",
      "application/pdf",
      buffer,
    );

    expect(result).toBe("PDF document content");
    expect(getTextMock).toHaveBeenCalledOnce();
    expect(destroyMock).toHaveBeenCalledOnce();
  });
  it("destroys the PDF parser when text extraction fails", async () => {
    getTextMock.mockRejectedValueOnce(new Error("PDF parsing failed"));

    const buffer = new TextEncoder().encode("fake PDF content")
      .buffer as ArrayBuffer;

    await expect(
      extractDocumentText("broken.pdf", "application/pdf", buffer),
    ).rejects.toThrow("PDF parsing failed");

    expect(destroyMock).toHaveBeenCalledOnce();
  });
  it("rejects a non-PDF filename with PDF MIME type", async () => {
    const buffer = new TextEncoder().encode("fake content")
      .buffer as ArrayBuffer;

    await expect(
      extractDocumentText("policy.txt", "application/pdf", buffer),
    ).rejects.toThrow("Unsupported document format.");

    expect(getTextMock).not.toHaveBeenCalled();
  });
  it("rejects filenames without an extension", async () => {
    const buffer = new TextEncoder().encode("Some content")
      .buffer as ArrayBuffer;

    await expect(
      extractDocumentText("policy", "text/plain", buffer),
    ).rejects.toThrow("Unsupported document format.");
  });
  it("rejects a PDF filename with an incorrect MIME type", async () => {
    const buffer = new TextEncoder().encode("fake PDF content")
      .buffer as ArrayBuffer;

    await expect(
      extractDocumentText("policy.pdf", "text/plain", buffer),
    ).rejects.toThrow("Unsupported document format.");

    expect(getTextMock).not.toHaveBeenCalled();
  });
  it("rejects documents with invalid UTF-8 encoding", async () => {
    const invalidBytes = new Uint8Array([0xc3, 0x28]);

    await expect(
      extractDocumentText("invalid.txt", "text/plain", invalidBytes.buffer),
    ).rejects.toThrow();
  });

  it("rejects documents exceeding the maximum extracted text size", async () => {
    const content = "a".repeat(500_001);
    const buffer = new TextEncoder().encode(content).buffer as ArrayBuffer;

    await expect(
      extractDocumentText("large.txt", "text/plain", buffer),
    ).rejects.toThrow(
      "The extracted document text exceeds the processing limit.",
    );
  });
  it("extracts text from a TXT file", async () => {
    const content = "Annual Leave Policy";
    const buffer = new TextEncoder().encode(content).buffer as ArrayBuffer;

    const result = await extractDocumentText(
      "policy.txt",
      "text/plain",
      buffer,
    );

    expect(result).toBe(content);
  });

  it("extracts text from a Markdown file", async () => {
    const content = "# Company Policy\n\nEmployees should request leave.";
    const buffer = new TextEncoder().encode(content).buffer as ArrayBuffer;

    const result = await extractDocumentText(
      "policy.md",
      "text/markdown",
      buffer,
    );

    expect(result).toBe(content);
  });

  it("normalizes whitespace in extracted text", async () => {
    const content = "First line\r\n\r\n\r\nSecond   line";
    const buffer = new TextEncoder().encode(content).buffer as ArrayBuffer;

    const result = await extractDocumentText(
      "policy.txt",
      "text/plain",
      buffer,
    );

    expect(result).toBe("First line\n\nSecond line");
  });

  it("rejects unsupported file formats", async () => {
    const buffer = new TextEncoder().encode("Some content")
      .buffer as ArrayBuffer;

    await expect(
      extractDocumentText("policy.docx", "application/docx", buffer),
    ).rejects.toThrow("Unsupported document format.");
  });

  it("rejects documents with no readable text", async () => {
    const buffer = new TextEncoder().encode("   \n   ").buffer as ArrayBuffer;

    await expect(
      extractDocumentText("empty.txt", "text/plain", buffer),
    ).rejects.toThrow("No readable text was found in this document.");
  });
});
