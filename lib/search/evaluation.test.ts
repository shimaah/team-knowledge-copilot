
import { describe, it, expect } from "vitest";
import { evaluateRetrieval } from "./evaluation";

describe("evaluateRetrieval", () => {
  const chunks = [
    {
      id: "chunk-1",
      document_id: "doc-1",
      content:
        "Annual leave requests must be sent to your manager at least five working days before leave begins.",
      chunk_index: 0,
    },
    {
      id: "chunk-2",
      document_id: "doc-1",
      content:
        "Employees should coordinate with their team before taking extended leave.",
      chunk_index: 1,
    },
    {
      id: "chunk-3",
      document_id: "doc-2",
      content:
        "Engineering standards require code reviews before merging changes.",
      chunk_index: 0,
    },
  ];

  const filenames = new Map([
    ["doc-1", "Annual Leave Policy.pdf"],
    ["doc-2", "Engineering Standards.md"],
  ]);

  const cases = [
    {
      name: "Find annual leave notice period",
      query: "How many days notice for annual leave?",
      expectedChunkIds: ["chunk-1"],
    },
    {
      name: "Find extended leave coordination rule",
      query: "How should employees coordinate extended leave?",
      expectedChunkIds: ["chunk-2"],
    },
    {
      name: "Find engineering review requirements",
      query: "What are the engineering code review requirements?",
      expectedChunkIds: ["chunk-3"],
    },
    {
      name: "Abstain for unrelated question",
      query: "What is the employee salary structure?",
      expectedChunkIds: [],
    },
  ];

  it("returns zero accuracy when there are no evaluation cases", () => {
    const evaluation = evaluateRetrieval(chunks, filenames, []);
  
    expect(evaluation.results).toEqual([]);
    expect(evaluation.total).toBe(0);
    expect(evaluation.passed).toBe(0);
    expect(evaluation.accuracy).toBe(0);
  });
  it("evaluates retrieval cases and calculates accuracy", () => {
    const evaluation = evaluateRetrieval(
      chunks,
      filenames,
      cases
    );

    expect(evaluation.total).toBe(4);
    expect(evaluation.passed).toBe(4);
    expect(evaluation.accuracy).toBe(1);
    expect(evaluation.results.every((result) => result.passed)).toBe(true);
  });

  it("reports a failed case when expected chunks are not retrieved", () => {
    const evaluation = evaluateRetrieval(
      chunks,
      filenames,
      [
        {
          name: "Incorrect expected chunk",
          query: "annual leave notice",
          expectedChunkIds: ["chunk-3"],
        },
      ]
    );

    expect(evaluation.passed).toBe(0);
    expect(evaluation.accuracy).toBe(0);
  });
});

