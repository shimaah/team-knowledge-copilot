"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const suggestions = [
  "How do I request time off?",
  "What are our engineering standards?",
  "Summarize the onboarding process",
];
type Citation = {
  documentId: string;
  filename: string;
  chunkId: string;
  chunkIndex: number;
};

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
  citations?: Citation[];
};

type Conversation = {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
};

export default function Home() {
  const [activeTab, setActiveTab] = useState<"chat" | "documents">("chat");
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  type DocumentItem = {
    id: string;
    name: string;
    type: string;
    status: string;
  };

  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [uploadSuccess, setUploadSuccess] = useState("");
  const [loadingDocuments, setLoadingDocuments] = useState(true);
  const [documentsError, setDocumentsError] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const router = useRouter();
  const [authError, setAuthError] = useState("");
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [isLoadingConversations, setIsLoadingConversations] = useState(true);
  const [isLoadingConversation, setIsLoadingConversation] = useState(false);
  const [conversationError, setConversationError] = useState("");
  const [deletingConversationId, setDeletingConversationId] = useState<
    string | null
  >(null);
  const [conversationDeleteError, setConversationDeleteError] = useState("");
  const conversationRequestId = useRef(0);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: isLoadingConversation ? "auto" : "smooth",
      block: "end",
    });
  }, [messages, isLoadingConversation, isSearching]);
  useEffect(() => {
    let cancelled = false;

    async function loadDocuments() {
      setLoadingDocuments(true);
      setDocumentsError("");

      try {
        const response = await fetch("/api/documents", {
          cache: "no-store",
        });

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.error || "Unable to load your documents.");
        }

        const loadedDocuments: DocumentItem[] = result.documents.map(
          (document: {
            id: string;
            filename: string;
            mime_type: string;
            status: string;
          }) => ({
            id: document.id,
            name: document.filename,
            type:
              document.mime_type === "application/pdf"
                ? "PDF"
                : document.mime_type === "text/plain"
                  ? "Text"
                  : "Markdown",
            status: document.status,
          }),
        );

        if (!cancelled) {
          setDocuments(loadedDocuments);
        }
      } catch (error) {
        if (!cancelled) {
          setDocumentsError(
            error instanceof Error
              ? error.message
              : "Unable to load your documents.",
          );
        }
      } finally {
        if (!cancelled) {
          setLoadingDocuments(false);
        }
      }
    }

    async function loadConversations() {
      setConversationError("");
      setIsLoadingConversations(true);

      try {
        const response = await fetch("/api/conversations", {
          cache: "no-store",
        });

        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            result.error || "Could not load conversation history.",
          );
        }

        if (!cancelled) {
          setConversations(result.conversations ?? []);
        }
      } catch (error) {
        console.error("Failed to load conversation:", error);

        setConversationError(
          error instanceof Error
            ? error.message
            : "Could not load this conversation.",
        );
      } finally {
        if (!cancelled) {
          setIsLoadingConversations(false);
        }
      }
    }

    void loadDocuments();
    void loadConversations();

    return () => {
      cancelled = true;
    };
  }, []);

  async function refreshDocuments() {
    setDocumentsError("");

    try {
      const response = await fetch("/api/documents", {
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to refresh documents.");
      }

      const refreshedDocuments: DocumentItem[] = result.documents.map(
        (document: {
          id: string;
          filename: string;
          mime_type: string;
          status: string;
        }) => ({
          id: document.id,
          name: document.filename,
          type:
            document.mime_type === "application/pdf"
              ? "PDF"
              : document.mime_type === "text/plain"
                ? "Text"
                : "Markdown",
          status: document.status,
        }),
      );

      setDocuments(refreshedDocuments);
    } catch (error) {
      setDocumentsError(
        error instanceof Error ? error.message : "Unable to refresh documents.",
      );
    }
  }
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

  async function handleDeleteDocument(id: string) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this document? This cannot be undone.",
    );

    if (!confirmed) return;

    setDeletingId(id);
    setDeleteError("");

    try {
      const response = await fetch("/api/documents", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ id }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not delete the document.");
      }

      await refreshDocuments();
    } catch (error) {
      setDeleteError(
        error instanceof Error
          ? error.message
          : "An unexpected error occurred while deleting.",
      );
    } finally {
      setDeletingId(null);
    }
  }

  async function handleUpload(file: File | undefined) {
    if (!file) return;

    setUploadError("");
    setUploadSuccess("");

    const allowedExtensions = [".pdf", ".txt", ".md", ".markdown"];
    const extension = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();

    if (!allowedExtensions.includes(extension)) {
      setUploadError("Choose a PDF, TXT, or Markdown file.");
      return;
    }

    if (file.size === 0) {
      setUploadError("The selected file is empty.");
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setUploadError("The maximum file size is 10 MB.");
      return;
    }

    setUploading(true);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/documents", {
        method: "POST",
        body: formData,
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Upload failed. Please try again.");
      }

      const uploaded = result.document;

      const type =
        uploaded.mime_type === "application/pdf"
          ? "PDF"
          : uploaded.mime_type === "text/plain"
            ? "Text"
            : "Markdown";

      setDocuments((current) => [
        {
          id: uploaded.id,
          name: uploaded.filename,
          type,
          status: uploaded.status,
        },
        ...current,
      ]);

      setUploadSuccess(`${uploaded.filename} uploaded. Processing...`);

      try {
        const processResponse = await fetch("/api/documents/process", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            documentId: uploaded.id,
          }),
        });

        const processResult = await processResponse.json();

        if (!processResponse.ok) {
          await refreshDocuments();

          setUploadSuccess("");
          setUploadError(
            processResult.error ||
              "The file was uploaded, but processing failed.",
          );
          return;
        }

        await refreshDocuments();

        setUploadSuccess(
          `${uploaded.filename} processed successfully (${processResult.chunkCount} chunks).`,
        );
      } catch {
        await refreshDocuments();

        setUploadSuccess("");
        setUploadError(
          "The file was uploaded, but processing could not be confirmed. Please check the document status.",
        );
      }
    } catch (error) {
      setUploadError(
        error instanceof Error
          ? error.message
          : "An unexpected error occurred.",
      );
    } finally {
      setUploading(false);
    }
  }
  async function refreshConversations() {
    const response = await fetch("/api/conversations", {
      cache: "no-store",
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || "Could not refresh conversations.");
    }

    setConversations(result.conversations ?? []);
  }

  async function deleteConversation(id: string) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this conversation? This action cannot be undone.",
    );

    if (!confirmed) return;

    setDeletingConversationId(id);
    setConversationDeleteError("");

    try {
      const response = await fetch(
        `/api/conversations?id=${encodeURIComponent(id)}`,
        { method: "DELETE" },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not delete conversation.");
      }

      const remainingConversations = conversations.filter(
        (conversation) => conversation.id !== id,
      );

      setConversations(remainingConversations);

      if (conversationId === id) {
        if (remainingConversations.length > 0) {
          await loadConversation(remainingConversations[0].id);
        } else {
          setConversationId(null);
          setMessages([]);
          setQuestion("");
          setActiveTab("chat");
        }
      }
    } catch (error) {
      console.error("Failed to delete conversation:", error);

      setConversationDeleteError(
        error instanceof Error
          ? error.message
          : "Could not delete conversation.",
      );
    } finally {
      setDeletingConversationId(null);
    }
  }

  async function sendMessage(text = question) {
    const trimmed = text.trim();
    if (!trimmed || isSearching || isLoadingConversation) return;

    setQuestion("");
    setActiveTab("chat");
    setIsSearching(true);

    let currentConversationId = conversationId;

    try {
      // 1. Create a conversation if this is the first question.
      if (!currentConversationId) {
        const conversationResponse = await fetch("/api/conversations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: trimmed.slice(0, 80),
          }),
        });

        const conversationResult = await conversationResponse.json();

        if (!conversationResponse.ok) {
          throw new Error(
            conversationResult.error || "Could not create conversation.",
          );
        }

        currentConversationId = conversationResult.conversation.id;
        setConversationId(currentConversationId);
        await refreshConversations();
      }

      // Helper to persist a message.
      async function saveMessage(message: ChatMessage) {
        const response = await fetch("/api/messages", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            conversationId: currentConversationId,
            role: message.role,
            content: message.content,
            citations: message.citations ?? [],
          }),
        });

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.error || "Could not save message.");
        }
      }

      // 2. Save the user's question.
      const userMessage: ChatMessage = {
        role: "user",
        content: trimmed,
      };

      setMessages((current) => [...current, userMessage]);
      await saveMessage(userMessage);

      // 3. Search uploaded documents.
      const response = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: trimmed,
          conversationId: currentConversationId,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Search failed.");
      }

      const citations: Citation[] = (result.results ?? []).map(
        (item: {
          document_id: string;
          filename: string;
          chunk_id: string;
          chunk_index: number;
        }) => ({
          documentId: item.document_id,
          filename: item.filename,
          chunkId: item.chunk_id,
          chunkIndex: item.chunk_index,
        }),
      );

      const assistantMessage: ChatMessage = {
        role: "assistant",
        content:
          typeof result.answer === "string" && result.answer.trim()
            ? result.answer
            : "I couldn't find relevant information in your uploaded documents.",
        citations,
      };

      // 4. Save and display the assistant's response.
      await saveMessage(assistantMessage);
      setMessages((current) => [...current, assistantMessage]);
    } catch (error) {
      const errorMessage =
        error instanceof Error
          ? error.message
          : "Something went wrong while processing your question.";

      setMessages((current) => [
        ...current,
        { role: "assistant", content: errorMessage },
      ]);
    } finally {
      setIsSearching(false);
    }
  }

  async function loadConversation(id: string) {
    const requestId = ++conversationRequestId.current;

    setIsLoadingConversation(true);
    setConversationError("");
    setConversationId(id);
    setActiveTab("chat");
    setMessages([]);

    try {
      const response = await fetch(
        `/api/messages?conversationId=${encodeURIComponent(id)}`,
        { cache: "no-store" },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not load conversation.");
      }

      // Ignore responses from conversations that are no longer selected.
      if (requestId !== conversationRequestId.current) return;

      const loadedMessages: ChatMessage[] = result.messages.map(
        (message: {
          role: "user" | "assistant";
          content: string;
          citations?: Citation[];
        }) => ({
          role: message.role,
          content: message.content,
          citations: message.citations ?? [],
        }),
      );

      setMessages(loadedMessages);
    } catch (error) {
      if (requestId !== conversationRequestId.current) return;

      console.error("Failed to load conversation:", error);

      setConversationError(
        error instanceof Error
          ? error.message
          : "Could not load this conversation.",
      );
    } finally {
      if (requestId === conversationRequestId.current) {
        setIsLoadingConversation(false);
      }
    }
  }

  return (
    <main className="min-h-screen bg-[#f7f8f6] text-[#19352e] md:flex md:h-dvh md:overflow-hidden">
      <aside className="flex w-full flex-col border-b border-[#e4e9e4] bg-white p-5 md:min-h-screen md:w-64 md:border-b-0 md:border-r md:h-dvh md:overflow-y-auto">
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

        <div className="mt-8">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-widest text-gray-400">
              Recent conversations
            </p>

            <button
              type="button"
              onClick={() => {
                conversationRequestId.current += 1;
                setConversationId(null);
                setMessages([]);
                setQuestion("");
                setIsLoadingConversation(false);
                setConversationError("");
                setActiveTab("chat");
              }}
              className="text-xs font-medium text-[#28734f] hover:underline"
            >
              + New
            </button>
          </div>

          {isLoadingConversations ? (
            <p className="px-2 py-3 text-xs text-gray-400">
              Loading conversations...
            </p>
          ) : conversations.length === 0 ? (
            <p className="px-2 py-3 text-xs leading-5 text-gray-400">
              Your conversations will appear here.
            </p>
          ) : (
            <div className="max-h-64 space-y-1 overflow-y-auto">
              {conversations.map((conversation) => (
                <div
                  key={conversation.id}
                  className={`group flex items-center gap-1 rounded-xl transition ${
                    conversationId === conversation.id
                      ? "bg-[#eaf3ed] text-[#14583e]"
                      : "text-gray-600 hover:bg-gray-50"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      void loadConversation(conversation.id);
                    }}
                    disabled={deletingConversationId !== null}
                    className="min-w-0 flex-1 truncate px-3 py-2 text-left text-sm disabled:cursor-wait"
                    title={conversation.title}
                  >
                    {conversation.title}
                  </button>

                  <button
                    type="button"
                    onClick={() => void deleteConversation(conversation.id)}
                    disabled={deletingConversationId !== null}
                    aria-label={`Delete conversation: ${conversation.title}`}
                    title="Delete conversation"
                    className="mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-gray-400 opacity-0 transition hover:bg-red-50 hover:text-red-600 focus:opacity-100 group-hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {deletingConversationId === conversation.id ? (
                      <span className="text-xs">…</span>
                    ) : (
                      "×"
                    )}
                  </button>
                </div>
              ))}
              {conversationDeleteError && (
                <p role="alert" className="mt-2 px-2 text-xs text-red-600">
                  {conversationDeleteError}
                </p>
              )}
            </div>
          )}
        </div>

        <div className="mt-auto hidden rounded-2xl bg-[#f5f7f3] p-4 md:block">
          <p className="text-sm font-semibold">your team&apos;sknowledge</p>
          <p className="mt-2 text-xs leading-5 text-gray-500">
            Find answers from your team&apos;s approved documentation, with
            sources you can verify.
          </p>
          <span className="mt-3 inline-flex items-center gap-2 text-xs text-[#28734f]">
            <span className="h-2 w-2 rounded-full bg-[#48a16c]" />
            Demo workspace
          </span>
        </div>
      </aside>

      <section className="flex min-h-[80vh] min-w-0 flex-1 flex-col md:h-dvh md:min-h-0">
        <header className="flex shrink-0 items-center justify-between border-b border-[#e4e9e4] bg-white px-5 py-4 md:px-9">
          <div>
            <p className="text-sm font-semibold">
              {activeTab === "chat"
                ? "Ask your knowledge base"
                : "Your documents"}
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
        {conversationError && activeTab === "chat" && (
          <div
            role="alert"
            className="mx-5 mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          >
            <p>{conversationError}</p>

            <button
              type="button"
              onClick={() => {
                if (conversationId) {
                  void loadConversation(conversationId);
                }
              }}
              className="mt-2 font-semibold underline"
            >
              Try again
            </button>
          </div>
        )}
        {activeTab === "chat" ? (
          <div className="mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col overflow-hidden px-5 py-8 md:px-10 md:py-12">
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              {messages.length === 0 && isLoadingConversation ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="space-y-6 py-2"
                >
                  <div className="flex items-center gap-3 text-sm text-gray-500">
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#dce8dd] border-t-[#28734f]" />
                    Loading conversation...
                  </div>

                  <div className="max-w-[90%] animate-pulse space-y-3 rounded-2xl border border-[#e5e9e3] bg-white p-4">
                    <div className="h-3 w-24 rounded bg-gray-200" />
                    <div className="h-3 w-full rounded bg-gray-100" />
                    <div className="h-3 w-4/5 rounded bg-gray-100" />
                  </div>

                  <div className="ml-auto max-w-[75%] animate-pulse space-y-3 rounded-2xl bg-[#e5efe6] p-4">
                    <div className="h-3 w-20 rounded bg-[#d1e2d3]" />
                    <div className="h-3 w-full rounded bg-[#d1e2d3]" />
                  </div>

                  <div className="max-w-[90%] animate-pulse space-y-3 rounded-2xl border border-[#e5e9e3] bg-white p-4">
                    <div className="h-3 w-28 rounded bg-gray-200" />
                    <div className="h-3 w-full rounded bg-gray-100" />
                    <div className="h-3 w-3/4 rounded bg-gray-100" />
                  </div>
                </div>
              ) : messages.length === 0 ? (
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
                    Ask a question about your team&apos;s documentation. Your
                    copilot will help you find the answer and show where it came
                    from.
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
                <div className="space-y-6">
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
                        {message.role === "user" ? "You" : "Knowledge Copilot"}
                      </p>

                      <p className="whitespace-pre-wrap">{message.content}</p>

                      {message.role === "assistant" &&
                      message.citations?.length ? (
                        <div className="mt-4 border-t border-[#e5e9e3] pt-3">
                          <p className="mb-2 text-xs font-semibold text-[#43805e]">
                            SOURCES
                          </p>

                          <ul className="space-y-2">
                            {message.citations.map((citation) => (
                              <li
                                key={citation.chunkId}
                                className="flex items-center gap-2 text-xs text-gray-500"
                              >
                                <span className="text-[#43805e]">↗</span>
                                <span>{citation.filename}</span>
                                <span className="text-gray-400">
                                  · Chunk {citation.chunkIndex + 1}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : null}
                    </div>
                  ))}

                  {isSearching && (
                    <div className="max-w-[90%] rounded-2xl border border-[#e5e9e3] bg-white p-4">
                      <p className="text-xs font-semibold text-gray-500">
                        Knowledge Copilot
                      </p>
                      <p className="mt-2 text-sm text-gray-500">
                        Searching your documents...
                      </p>
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>
              )}
            </div>

            <form
              onSubmit={(event) => {
                event.preventDefault();
                sendMessage();
              }}
              className="mt-8 rounded-2xl border border-[#dce4dc] bg-white p-3 shadow-sm shrink-0"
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
                placeholder="Ask anything about your team's knowledge..."
                rows={2}
                className="w-full resize-none bg-transparent px-2 py-2 text-sm outline-none placeholder:text-gray-400"
              />
              <div className="flex items-center justify-between px-1 pt-2">
                <span className="text-xs text-gray-400">
                  Enter to send · Shift + Enter for a new line
                </span>
                <button
                  type="submit"
                  disabled={
                    !question.trim() || isSearching || isLoadingConversation
                  }
                  className="rounded-xl bg-[#164a39] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#103b2e] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {isSearching ? "Searching..." : "Send ↗"}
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
                  Documents uploaded to your private knowledge workspace.
                </p>
              </div>
              <span className="rounded-xl bg-[#e5efe6] px-3 py-2 text-sm text-[#20563c]">
                {documents.length} files
              </span>
            </div>

            <div className="mb-6 rounded-2xl border border-dashed border-[#b9cbb9] bg-white p-8 text-center">
              <span className="text-3xl">⇧</span>
              <p className="mt-3 font-medium">Upload a knowledge document</p>
              <p className="mt-2 text-sm text-gray-500">
                PDF, TXT, or Markdown · Maximum 10 MB
              </p>

              <label className="mt-5 inline-flex cursor-pointer items-center rounded-xl bg-[#164a39] px-5 py-3 text-sm font-medium text-white hover:bg-[#103b2e]">
                {uploading ? "Uploading..." : "Choose a file"}
                <input
                  type="file"
                  accept=".pdf,.txt,.md,.markdown,application/pdf,text/plain,text/markdown"
                  disabled={uploading}
                  className="sr-only"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    void handleUpload(file);
                    event.target.value = "";
                  }}
                />
              </label>

              {uploadError && (
                <p role="alert" className="mt-4 text-sm text-red-600">
                  {uploadError}
                </p>
              )}

              {uploadSuccess && (
                <p role="status" className="mt-4 text-sm text-green-700">
                  {uploadSuccess}
                </p>
              )}
            </div>
            {loadingDocuments && (
              <p className="mb-4 text-sm text-gray-500">
                Loading your documents...
              </p>
            )}

            {documentsError && (
              <div
                role="alert"
                className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
              >
                {documentsError}
                <button
                  onClick={() => window.location.reload()}
                  className="ml-3 font-semibold underline"
                >
                  Retry
                </button>
              </div>
            )}
            {deleteError && (
              <p role="alert" className="mb-4 text-sm text-red-600">
                {deleteError}
              </p>
            )}

            <div className="overflow-hidden rounded-2xl border border-[#e3e8e1] bg-white">
              {!loadingDocuments && documents.length === 0 ? (
                <p className="p-8 text-center text-sm text-gray-500">
                  No documents yet. Upload your first knowledge source above.
                </p>
              ) : (
                documents.map((document) => (
                  <div
                    key={document.id}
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
                      <p className="truncate text-sm font-medium">
                        {document.name}
                      </p>
                      <p className="mt-1 text-xs text-gray-500">
                        {document.type}
                      </p>
                    </div>
                    <span className="rounded-full bg-[#e8f4e9] px-2.5 py-1 text-xs text-[#267044]">
                      {document.status === "pending"
                        ? "Pending"
                        : document.status === "processing"
                          ? "Processing"
                          : document.status === "ready"
                            ? "Ready"
                            : document.status}
                    </span>
                    <button
                      type="button"
                      aria-label={`Delete ${document.name}`}
                      disabled={deletingId !== null}
                      onClick={() => void handleDeleteDocument(document.id)}
                      className="rounded-lg px-2 py-1 text-gray-400 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {deletingId === document.id ? "…" : "×"}
                    </button>
                  </div>
                ))
              )}
            </div>
            <p className="mt-4 text-xs leading-5 text-gray-400">
              Your documents are stored securely in your private workspace. You
              can delete a document at any time.
            </p>
          </div>
        )}
      </section>
    </main>
  );
}
