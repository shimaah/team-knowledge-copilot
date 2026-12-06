import {
  EMBEDDING_DIMENSIONS,
  type EmbeddingProvider,
  type EmbeddingTaskType,
} from "./provider";
import { gemini } from "@/lib/ai/gemini";

const EMBEDDING_MODEL = "gemini-embedding-001";
const BATCH_SIZE = 50;

function validateEmbedding(values?: number[]): number[] {
  if (!values || values.length !== EMBEDDING_DIMENSIONS) {
    throw new Error("Gemini returned an invalid embedding.");
  }

  if (!values.every(Number.isFinite)) {
    throw new Error("Gemini returned non-finite embedding values.");
  }

  return values;
}

export class GeminiEmbeddingProvider implements EmbeddingProvider {
  async embed(
    text: string,
    taskType: EmbeddingTaskType = "RETRIEVAL_DOCUMENT",
  ): Promise<number[]> {
    if (!text.trim()) {
      throw new Error("Cannot generate an embedding for empty text.");
    }

    const response = await gemini.models.embedContent({
      model: EMBEDDING_MODEL,
      contents: text,
      config: {
        taskType,
        outputDimensionality: EMBEDDING_DIMENSIONS,
      },
    });

    return validateEmbedding(response.embeddings?.[0]?.values);
  }

  async embedMany(
    texts: string[],
    taskType: EmbeddingTaskType = "RETRIEVAL_DOCUMENT",
  ): Promise<number[][]> {
    if (texts.some((text) => !text.trim())) {
      throw new Error("Cannot generate embeddings for empty text.");
    }

    const results: number[][] = [];

    for (let i = 0; i < texts.length; i += BATCH_SIZE) {
      const batch = texts.slice(i, i + BATCH_SIZE);

      const response = await gemini.models.embedContent({
        model: EMBEDDING_MODEL,
        contents: batch,
        config: {
          taskType,
          outputDimensionality: EMBEDDING_DIMENSIONS,
        },
      });

      const embeddings = response.embeddings;

      if (!embeddings || embeddings.length !== batch.length) {
        throw new Error("Gemini returned an incomplete batch of embeddings.");
      }

      results.push(
        ...embeddings.map((embedding) => validateEmbedding(embedding.values)),
      );
    }

    return results;
  }
}
