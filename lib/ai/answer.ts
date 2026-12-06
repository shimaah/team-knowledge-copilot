import { gemini } from "@/lib/ai/gemini";

const GENERATION_MODEL = "gemini-3.5-flash-lite";

type AnswerSource = {
  filename: string;
  content: string;
  chunk_index: number;
};

type GenerateAnswerInput = {
  question: string;
  sources: AnswerSource[];
};

export async function generateAnswer({
  question,
  sources,
}: GenerateAnswerInput): Promise<string> {
  if (!question.trim()) {
    throw new Error("Question cannot be empty.");
  }

  if (sources.length === 0) {
    return "I couldn't find relevant information in your uploaded documents.";
  }

  const context = sources
    .map(
      (source, index) =>
        `[Source ${index + 1}: ${source.filename}, Chunk ${source.chunk_index}]\n${source.content}`,
    )
    .join("\n\n");

  const response = await gemini.models.generateContent({
    model: GENERATION_MODEL,
    contents: `
You are a team knowledge assistant.

Answer the user's question using ONLY the information in the provided sources.

Rules:
- Do not use outside knowledge.
- Do not invent facts or fill in missing information.
- If the sources do not contain enough information, say:
  "I couldn't find relevant information in your uploaded documents."
- Give a clear, concise, natural-language answer.
- Do not create source citations yourself. The application handles citations separately.

Sources:
${context}

User question:
${question}
`,
  });

  const answer = response.text?.trim();

  if (!answer) {
    throw new Error("Gemini returned an empty answer.");
  }

  return answer;
}
