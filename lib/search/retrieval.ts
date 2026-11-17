
const stopWords = new Set([
    "what", "who", "how", "when", "where", "why",
    "is", "are", "was", "were", "the", "a", "an",
    "to", "of", "in", "on", "for", "and", "or",
    "do", "does", "did", "can", "could", "would",
    "many", "much", "please", "tell", "me", "about",
  ]);
  
  export function tokenize(text: string): string[] {
    return (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
      .filter((word) => !stopWords.has(word));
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
    limit = 5
  ): SearchResult[] {
    const queryTerms = [...new Set(tokenize(query))];
  
    if (queryTerms.length === 0) return [];
  
    return chunks
      .map((chunk) => {
        const contentTerms = new Set(tokenize(chunk.content));
  
        const matchedTerms = queryTerms.filter((term) =>
          contentTerms.has(term)
        );
  
        return {
          chunk_id: chunk.id,
          document_id: chunk.document_id,
          filename: filenameById.get(chunk.document_id) ?? "Unknown document",
          content: chunk.content,
          chunk_index: chunk.chunk_index,
          similarity: matchedTerms.length / queryTerms.length,
          matchedTerms: matchedTerms.length,
        };
      })
      .filter(
        (result) =>
          result.matchedTerms >= Math.min(2, queryTerms.length)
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
  