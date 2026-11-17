
import { rankChunks } from "./retrieval";

type EvaluationChunk = {
  id: string;
  document_id: string;
  content: string;
  chunk_index: number;
};

type EvaluationCase = {
  name: string;
  query: string;
  expectedChunkIds: string[];
};

export type EvaluationResult = {
  name: string;
  passed: boolean;
  expectedChunkIds: string[];
  actualChunkIds: string[];
};

export function evaluateRetrieval(
  chunks: EvaluationChunk[],
  filenameById: Map<string, string>,
  cases: EvaluationCase[]
): {
  results: EvaluationResult[];
  total: number;
  passed: number;
  accuracy: number;
} {
  const results = cases.map((testCase) => {
    const actualChunkIds = rankChunks(
      chunks,
      filenameById,
      testCase.query
    ).map((result) => result.chunk_id);

    const expected = new Set(testCase.expectedChunkIds);
    const actual = new Set(actualChunkIds);

    const passed =
      expected.size === actual.size &&
      [...expected].every((id) => actual.has(id));

    return {
      name: testCase.name,
      passed,
      expectedChunkIds: [...expected],
      actualChunkIds,
    };
  });

  const passed = results.filter((result) => result.passed).length;

  return {
    results,
    total: results.length,
    passed,
    accuracy: results.length === 0 ? 0 : passed / results.length,
  };
}
