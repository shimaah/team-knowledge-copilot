
"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const initialDocuments = [
  { name: "Employee Handbook.md", type: "Markdown", status: "Ready" },
  { name: "Engineering Guidelines.pdf", type: "PDF", status: "Ready" },
  { name: "Onboarding Guide.txt", type: "Text", status: "Ready" },
];

const suggestions = [
  "How do I request time off?",
  "What are our engineering standards?",
  "Summarize the onboarding process",
];

export default function Home() {
  const [activeTab, setActiveTab] = useState<"chat" | "documents">("chat");
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<
    { role: "user" | "assistant"; content: string }[]
  >([]);
  const [documents, setDocuments] = useState(initialDocuments);

  const router = useRouter();
const [authError, setAuthError] = useState("");

async function handleSignOut() {
  setAuthError("");

  const supabase = createClient();
  const { error } = await supabase.auth.signOut({ scope: "local" });

  if (error) {
    setAuthError("Unable to sign out. Please try again.");
    return;
  }

  router.replace("/auth");
  router.refresh();
}
  function sendMessage(text = question) {
    const trimmed = text.trim();
    if (!trimmed) return;

    setMessages((current) => [
      ...current,
      { role: "user", content: trimmed },
      {
        role: "assistant",
        content:
          "This is a demo response. Once we connect the document retrieval pipeline and AI model, I'll answer using your uploaded documents and provide source citations.",
      },
    ]);
    setQuestion("");
    setActiveTab("chat");
  }

  return (
    <main className="min-h-screen bg-[#f7f8f6] text-[#19352e] md:flex">
      <aside className="flex w-full flex-col border-b border-[#e4e9e4] bg-white p-5 md:min-h-screen md:w-64 md:border-b-0 md:border-r">
        <Link href="/" className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#103b31] text-lg font-bold text-white">
            K
          </span>
          <span>
            <span className="block font-semibold">Knowledge Copilot</span>
            <span className="text-xs text-gray-500">Team workspace</span>
          </span>
        </Link>

        <p className="mb-3 mt-9 text-xs font-semibold uppercase tracking-widest text-gray-400">
          Workspace
        </p>

        <button
          onClick={() => setActiveTab("chat")}
          className={`mb-2 flex items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-medium ${
            activeTab === "chat"
              ? "bg-[#eaf3ed] text-[#14583e]"
              : "text-gray-600 hover:bg-gray-50"
          }`}
        >
          <span>✳</span> Ask a question
        </button>

        <button
          onClick={() => setActiveTab("documents")}
          className={`flex items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-medium ${
            activeTab === "documents"
              ? "bg-[#eaf3ed] text-[#14583e]"
              : "text-gray-600 hover:bg-gray-50"
          }`}
        >
          <span>▤</span> Documents
          <span className="ml-auto rounded-md bg-gray-100 px-2 py-0.5 text-xs">
            {documents.length}
          </span>
        </button>

        <div className="mt-auto hidden rounded-2xl bg-[#f5f7f3] p-4 md:block">
          <p className="text-sm font-semibold">your team&apos;sknowledge</p>
          <p className="mt-2 text-xs leading-5 text-gray-500">
            Find answers from your team&apos;s approved documentation, with sources
            you can verify.
          </p>
          <span className="mt-3 inline-flex items-center gap-2 text-xs text-[#28734f]">
            <span className="h-2 w-2 rounded-full bg-[#48a16c]" />
            Demo workspace
          </span>
        </div>
      </aside>

      <section className="flex min-h-[80vh] min-w-0 flex-1 flex-col md:min-h-screen">
        <header className="flex items-center justify-between border-b border-[#e4e9e4] bg-white px-5 py-4 md:px-9">
          <div>
            <p className="text-sm font-semibold">
              {activeTab === "chat" ? "Ask your knowledge base" : "Your documents"}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              {activeTab === "chat"
                ? "Answers grounded in your team&apos;s knowledge"
                : "Manage the sources available to your copilot"}
            </p>
          </div>
          <span className="rounded-full border border-[#e1e8e0] px-3 py-1.5 text-xs text-gray-500">
          <div className="flex items-center gap-3">
  <span className="rounded-full border border-[#e1e8e0] px-3 py-1.5 text-xs text-gray-500">
    Prototype
  </span>

  <button
    onClick={handleSignOut}
    className="rounded-xl border border-gray-200 px-3 py-2 text-sm hover:bg-gray-50"
  >
    Sign out
  </button>
</div>
          </span>
        </header>
        {authError && (
  <p role="alert" className="px-5 pt-3 text-sm text-red-600">
    {authError}
  </p>
)}
        {activeTab === "chat" ? (
          <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-5 py-8 md:px-10 md:py-12">
            {messages.length === 0 ? (
              <div className="my-auto">
                <span className="mb-5 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#e4efe5] text-2xl">
                  ✳
                </span>
                <p className="mb-3 text-sm font-medium text-[#43805e]">
                  YOUR TEAM&apos;S KNOWLEDGE, MADE ACCESSIBLE
                </p>
                <h1 className="max-w-2xl text-3xl font-semibold leading-tight tracking-tight md:text-5xl">
                  What would you like to know?
                </h1>
                <p className="mt-4 max-w-xl text-sm leading-6 text-gray-500 md:text-base">
                  Ask a question about your team&apos;s documentation. Your copilot
                  will help you find the answer and show where it came from.
                </p>

                <div className="mt-8 grid gap-3 sm:grid-cols-3">
                  {suggestions.map((suggestion) => (
                    <button
                      key={suggestion}
                      onClick={() => sendMessage(suggestion)}
                      className="rounded-2xl border border-[#e2e8e1] bg-white p-4 text-left text-sm leading-6 transition hover:border-[#8eb49a] hover:shadow-sm"
                    >
                      <span className="mb-4 block text-[#4d8b67]">↗</span>
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex-1 space-y-6">
                {messages.map((message, index) => (
                  <div
                    key={index}
                    className={`rounded-2xl p-4 text-sm leading-7 ${
                      message.role === "user"
                        ? "ml-auto max-w-[85%] bg-[#e5efe6]"
                        : "max-w-[90%] border border-[#e5e9e3] bg-white"
                    }`}
                  >
                    <p className="mb-1 text-xs font-semibold text-gray-500">
                      {message.role === "user" ? "You" : "Knowledge Copilot · Demo"}
                    </p>
                    {message.content}
                  </div>
                ))}
                <p className="text-xs text-gray-400">
                  Demo content only — responses are not yet based on documents.
                </p>
              </div>
            )}

            <form
              onSubmit={(event) => {
                event.preventDefault();
                sendMessage();
              }}
              className="mt-8 rounded-2xl border border-[#dce4dc] bg-white p-3 shadow-sm"
            >
              <textarea
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    sendMessage();
                  }
                }}
                placeholder="Ask anything about your team&apos;s knowledge..."
                rows={2}
                className="w-full resize-none bg-transparent px-2 py-2 text-sm outline-none placeholder:text-gray-400"
              />
              <div className="flex items-center justify-between px-1 pt-2">
                <span className="text-xs text-gray-400">
                  Enter to send · Shift + Enter for a new line
                </span>
                <button
                  type="submit"
                  disabled={!question.trim()}
                  className="rounded-xl bg-[#164a39] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#103b2e] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Send ↗
                </button>
              </div>
            </form>
          </div>
        ) : (
          <div className="mx-auto w-full max-w-4xl flex-1 px-5 py-8 md:px-10 md:py-12">
            <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="text-3xl font-semibold tracking-tight">
                  Knowledge sources
                </h1>
                <p className="mt-2 text-sm text-gray-500">
                  These sample documents are placeholders for the UI.
                </p>
              </div>
              <span className="rounded-xl bg-[#e5efe6] px-3 py-2 text-sm text-[#20563c]">
                {documents.length} sample files
              </span>
            </div>

            <div className="mb-6 rounded-2xl border border-dashed border-[#b9cbb9] bg-white p-8 text-center">
              <span className="text-3xl">⇧</span>
              <p className="mt-3 font-medium">Document upload comes next</p>
              <p className="mt-2 text-sm text-gray-500">
                We&apos;ll add secure PDF, TXT, and Markdown uploads after the
                backend is ready.
              </p>
            </div>

            <div className="overflow-hidden rounded-2xl border border-[#e3e8e1] bg-white">
              {documents.map((document) => (
                <div
                  key={document.name}
                  className="flex items-center gap-3 border-b border-[#edf0eb] p-4 last:border-b-0"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#f0f3ed] text-xs font-semibold">
                    {document.type === "PDF"
                      ? "PDF"
                      : document.type === "Text"
                        ? "TXT"
                        : "MD"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{document.name}</p>
                    <p className="mt-1 text-xs text-gray-500">{document.type}</p>
                  </div>
                  <span className="rounded-full bg-[#e8f4e9] px-2.5 py-1 text-xs text-[#267044]">
                    {document.status}
                  </span>
                  <button
                    aria-label={`Remove ${document.name}`}
                    onClick={() =>
                      setDocuments((current) =>
                        current.filter((item) => item.name !== document.name)
                      )
                    }
                    className="rounded-lg px-2 py-1 text-gray-400 hover:bg-red-50 hover:text-red-600"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs leading-5 text-gray-400">
              Sample entries only. Removing one changes the local demo state;
              no files are uploaded or deleted.
            </p>
          </div>
        )}
      </section>
    </main>
  );
}
