import { describe, it, expect } from "vitest";
import { tokenize, rankChunks } from "./retrieval";

describe("tokenize", () => {
  it("converts text to lowercase words and removes stopwords", () => {
    expect(tokenize("What is the Annual Leave Policy?")).toEqual([
      "annual",
      "leave",
      "policy",
    ]);
  });

  it("handles punctuation and empty input", () => {
    expect(tokenize("")).toEqual([]);
    expect(tokenize("Hello, team!")).toEqual(["hello", "team"]);
  });
});

describe("rankChunks", () => {
  const chunks = [
    {
      id: "chunk-1",
      document_id: "doc-1",
      content: "Annual leave requests must be sent to your manager.",
      chunk_index: 0,
    },
    {
      id: "chunk-2",
      document_id: "doc-2",
      content: "Engineering standards require code reviews.",
      chunk_index: 0,
    },
    {
      id: "chunk-3",
      document_id: "doc-1",
      content: "Annual leave requests require five working days notice.",
      chunk_index: 1,
    },
  ];

  const filenames = new Map([
    ["doc-1", "Annual Leave Policy.pdf"],
    ["doc-2", "Engineering Standards.md"],
  ]);

  it("prioritizes the education chunk when asking about a person's educational background", () => {
    const resumeChunks = [
      {
        id: "identity",
        document_id: "resume",
        content: "Shimaa Hassan\nFrontend Developer",
        chunk_index: 0,
      },
      {
        id: "education",
        document_id: "resume",
        content:
          "Web and User Interface Design | Information Technology Institute (ITI)\n10 2016 – 06 2017\n9 Month Professional Diploma.",
        chunk_index: 1,
      },
    ];

    const results = rankChunks(
      resumeChunks,
      new Map([["resume", "Shimaa Hassan.pdf"]]),
      "What is Shimaa Hassan's educational background?",
    );

    expect(results).toHaveLength(1);
    expect(results[0].chunk_id).toBe("education");
    expect(results[0].content).toContain("Information Technology Institute");
  });
  it("prioritizes the experience chunk when asking about a person's current workplace", () => {
    const resumeChunks = [
      {
        id: "identity",
        document_id: "resume",
        content: "Shimaa Hassan\nFrontend Developer",
        chunk_index: 0,
      },
      {
        id: "experience",
        document_id: "resume",
        content:
          "EXPERIENCE\nSenior Frontend Developer | Tree\n03 2025 – Present\nWorked across multiple products.",
        chunk_index: 1,
      },
    ];

    const results = rankChunks(
      resumeChunks,
      new Map([["resume", "Shimaa Hassan.pdf"]]),
      "Where does Shimaa Hassan currently work?",
    );

    expect(results.length).toBeGreaterThan(0);
    expect(results).toHaveLength(1);
    expect(results[0].chunk_id).toBe("experience");
    expect(results[0].content).toContain("Tree");
  });

  it("uses Unknown document when the filename is not found", () => {
    const result = rankChunks(
      [
        {
          id: "chunk-1",
          document_id: "missing-doc",
          content: "Annual leave policy requests",
          chunk_index: 0,
        },
      ],
      new Map(),
      "annual leave",
    );

    expect(result).toHaveLength(1);
    expect(result[0].filename).toBe("Unknown document");
  });
  it("returns relevant chunks ranked by keyword similarity", () => {
    const results = rankChunks(chunks, filenames, "annual leave requests");

    expect(results).toHaveLength(2);
    expect(results[0].chunk_id).toBe("chunk-1");
    expect(results[0].filename).toBe("Annual Leave Policy.pdf");
  });

  it("returns no results when no chunks match", () => {
    const results = rankChunks(chunks, filenames, "employee salaries");

    expect(results).toEqual([]);
  });

  it("returns no results for a query containing only stopwords", () => {
    const results = rankChunks(chunks, filenames, "what is the");

    expect(results).toEqual([]);
  });

  it("respects the result limit", () => {
    const results = rankChunks(chunks, filenames, "annual leave requests", 1);

    expect(results).toHaveLength(1);
  });
});
