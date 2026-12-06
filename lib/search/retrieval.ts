const stopWords = new Set([
  "what",
  "who",
  "how",
  "when",
  "where",
  "why",
  "is",
  "are",
  "was",
  "were",
  "the",
  "a",
  "an",
  "to",
  "of",
  "in",
  "on",
  "for",
  "and",
  "or",
  "do",
  "does",
  "did",
  "can",
  "could",
  "would",
  "many",
  "much",
  "please",
  "tell",
  "me",
  "about",
]);

export function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter(
    (word) => !stopWords.has(word),
  );
}

type SearchChunk = {
  id: string;
  document_id: string;
  content: string;
  chunk_index: number;
};

export type SearchResult = {
  chunk_id: string;
  document_id: string;
  filename: string;
  content: string;
  chunk_index: number;
  similarity: number;
};

export function rankChunks(
  chunks: SearchChunk[],
  filenameById: Map<string, string>,
  query: string,
  limit = 5,
): SearchResult[] {
  const queryTerms = [...new Set(tokenize(query))];

  if (queryTerms.length === 0) return [];

  const workplaceIntent =
    /\b(work|works|working|worked|workplace|company|employer|position|job|career)\b/i.test(
      query,
    );

  const educationIntent =
    /\b(education|educational|degree|diploma|university|college|studied|study|academic|qualification|qualifications)\b/i.test(
      query,
    );
  // Find the strongest identity match within each document.
  const identityMatchesByDocument = new Map<string, number>();

  for (const chunk of chunks) {
    const contentTerms = new Set(tokenize(chunk.content));
    const matchedCount = queryTerms.filter((term) =>
      contentTerms.has(term),
    ).length;

    const previousCount = identityMatchesByDocument.get(chunk.document_id) ?? 0;

    identityMatchesByDocument.set(
      chunk.document_id,
      Math.max(previousCount, matchedCount),
    );
  }

  const documentsWithCurrentExperience = new Set(
    chunks
      .filter((chunk) => {
        const identityMatches =
          identityMatchesByDocument.get(chunk.document_id) ?? 0;

        return (
          workplaceIntent &&
          /^\s*EXPERIENCE\s*$/im.test(chunk.content) &&
          /\b(present|currently|current)\b/i.test(chunk.content) &&
          identityMatches >= 2
        );
      })
      .map((chunk) => chunk.document_id),
  );
  const documentsWithRelevantEducation = new Set(
    chunks
      .filter((chunk) => {
        const identityMatches =
          identityMatchesByDocument.get(chunk.document_id) ?? 0;

        const isEducationSection =
          /^\s*EDUCATION\s*$/im.test(chunk.content) ||
          /^Web and User Interface Design\s*\|/im.test(chunk.content);

        return educationIntent && isEducationSection && identityMatches >= 2;
      })
      .map((chunk) => chunk.document_id),
  );
  return chunks
    .map((chunk) => {
      const contentTerms = new Set(tokenize(chunk.content));

      const matchedTerms = queryTerms.filter((term) => contentTerms.has(term));

      const identityMatches =
        identityMatchesByDocument.get(chunk.document_id) ?? 0;

      const isExperienceSection = /^\s*EXPERIENCE\s*$/im.test(chunk.content);

      const isEducationSection =
        /^\s*EDUCATION\s*$/im.test(chunk.content) ||
        /^Web and User Interface Design\s*\|/im.test(chunk.content);
      const hasCurrentRole = /\b(present|currently|current)\b/i.test(
        chunk.content,
      );

      const hasContextualRelevance =
        (workplaceIntent &&
          isExperienceSection &&
          hasCurrentRole &&
          identityMatches >= 2) ||
        (educationIntent && isEducationSection && identityMatches >= 2);

      const similarity = matchedTerms.length / queryTerms.length;

      const contextualSimilarity = hasContextualRelevance
        ? Math.max(similarity, (identityMatches + 1) / queryTerms.length)
        : similarity;

      return {
        chunk_id: chunk.id,
        document_id: chunk.document_id,
        filename: filenameById.get(chunk.document_id) ?? "Unknown document",
        content: chunk.content,
        chunk_index: chunk.chunk_index,
        similarity: contextualSimilarity,
        matchedTerms: matchedTerms.length,
        hasContextualRelevance,
      };
    })
    .filter(
      (result) =>
        (result.matchedTerms >= Math.min(2, queryTerms.length) ||
          result.hasContextualRelevance) &&
        ((!documentsWithCurrentExperience.has(result.document_id) &&
          !documentsWithRelevantEducation.has(result.document_id)) ||
          result.hasContextualRelevance),
    )
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, limit)
    .map((result) => ({
      chunk_id: result.chunk_id,
      document_id: result.document_id,
      filename: result.filename,
      content: result.content,
      chunk_index: result.chunk_index,
      similarity: result.similarity,
    }));
}
