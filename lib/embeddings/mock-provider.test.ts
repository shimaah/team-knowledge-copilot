import { describe, expect, it } from "vitest";
import { MockEmbeddingProvider } from "./mock-provider";
import { EMBEDDING_DIMENSIONS } from "./provider";

describe("MockEmbeddingProvider", () => {
  const provider = new MockEmbeddingProvider();

  it("rejects text containing no letters or numbers", async () => {
    await expect(provider.embed("!!! --- ...")).rejects.toThrow(
      "Cannot generate an embedding for text without letters or numbers.",
    );
  });
  it("returns an embedding with the expected dimensions", async () => {
    const embedding = await provider.embed("Annual leave policy");

    expect(embedding).toHaveLength(EMBEDDING_DIMENSIONS);
  });

  it("returns normalized vectors", async () => {
    const embedding = await provider.embed("Annual leave policy");

    const magnitude = Math.sqrt(
      embedding.reduce((sum, value) => sum + value ** 2, 0),
    );

    expect(magnitude).toBeCloseTo(1, 10);
  });

  it("returns the same embedding for identical text", async () => {
    const first = await provider.embed("Company annual leave policy");
    const second = await provider.embed("Company annual leave policy");

    expect(first).toEqual(second);
  });

  it("returns different embeddings for different text", async () => {
    const first = await provider.embed("Annual leave policy");
    const second = await provider.embed("Technical documentation");

    expect(first).not.toEqual(second);
  });

  it("rejects empty text", async () => {
    await expect(provider.embed("   ")).rejects.toThrow(
      "Cannot generate an embedding for empty text.",
    );
  });
});
