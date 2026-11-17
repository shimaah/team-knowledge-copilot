
import {
    EMBEDDING_DIMENSIONS,
    type EmbeddingProvider,
  } from "./provider";
  
  export class MockEmbeddingProvider implements EmbeddingProvider {
    async embed(text: string): Promise<number[]> {
      if (!text.trim()) {
        throw new Error("Cannot generate an embedding for empty text.");
      }
  
      const vector = new Array<number>(
        EMBEDDING_DIMENSIONS
      ).fill(0);
  
      const tokens = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

      if (tokens.length === 0) {
        throw new Error(
          "Cannot generate an embedding for text without letters or numbers."
        );
      }
  
      for (const token of tokens) {
        let hash = 2166136261;
  
        for (let i = 0; i < token.length; i++) {
          hash ^= token.charCodeAt(i);
          hash = Math.imul(hash, 16777619);
        }
  
        const index = (hash >>> 0) % EMBEDDING_DIMENSIONS;
        const sign = hash & 1 ? 1 : -1;
  
        vector[index] += sign;
      }
  
      const magnitude = Math.sqrt(
        vector.reduce((sum, value) => sum + value * value, 0)
      );
  
      return vector.map((value) => value / magnitude);
    }
  }
  