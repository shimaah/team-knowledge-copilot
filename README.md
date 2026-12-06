# Team Knowledge Copilot

An AI-powered internal knowledge assistant that helps teams search, retrieve, and understand information from their documents through a conversational interface.

**Live Demo:** [https://team-knowledge-copilot.vercel.app](https://team-knowledge-copilot.vercel.app)

## Overview

Team Knowledge Copilot is a Retrieval-Augmented Generation (RAG) application that allows authenticated users to upload documents and ask questions about their content.

Instead of relying on general AI knowledge, the application retrieves relevant information from uploaded documents and uses Google Gemini to generate contextual answers with source citations.

When the uploaded documents don't contain sufficient information, the assistant abstains rather than inventing an answer.

## Key Features

- **Authentication:** Secure email/password authentication using Supabase Auth.
- **Document Management:** Upload, view, and delete PDF, TXT, and Markdown documents.
- **Document Processing:** Extract text, split documents into overlapping chunks, and generate embeddings.
- **Semantic Search:** Retrieve relevant document chunks using vector similarity search.
- **AI-Powered Answers:** Generate natural-language answers using Google Gemini.
- **Source Citations:** Display the source document associated with retrieved information.
- **Safe Abstention:** Avoid unsupported answers when relevant information is unavailable.
- **Conversation History:** Save and retrieve previous conversations and messages.
- **Interaction Logging:** Record AI interaction metadata, outcomes, latency, and context references.
- **Data Isolation:** Apply user ownership checks and Supabase Row Level Security (RLS).

## Technology Stack

| Category             | Technology                  |
| -------------------- | --------------------------- |
| Frontend             | Next.js, React, TypeScript  |
| Styling              | Tailwind CSS                |
| Backend              | Next.js API Routes          |
| Authentication       | Supabase Auth               |
| Database             | Supabase PostgreSQL         |
| Vector Search        | pgvector                    |
| File Storage         | Supabase Storage            |
| AI Embeddings        | Google Gemini Embedding API |
| AI Answer Generation | Google Gemini               |
| Validation           | Zod                         |
| Testing              | Vitest                      |
| Code Formatting      | Prettier                    |
| Deployment           | Vercel                      |

## How It Works

The application follows a Retrieval-Augmented Generation (RAG) workflow.

1. **Authentication:** The user signs in through Supabase Auth.
2. **Document Upload:** The user uploads a supported document.
3. **Text Extraction:** The application extracts text from the uploaded file.
4. **Chunking:** The extracted text is divided into smaller, overlapping sections.
5. **Embedding Generation:** Gemini generates vector embeddings for the document chunks.
6. **Storage:** Document chunks and embeddings are stored in Supabase PostgreSQL.
7. **Question Processing:** The user's question is converted into an embedding.
8. **Semantic Retrieval:** The application searches for relevant document chunks using vector similarity.
9. **Answer Generation:** Gemini generates an answer using the retrieved content as context.
10. **Citation and Persistence:** The answer and its supporting document references are saved and displayed in the conversation.

If relevant information cannot be retrieved, the application returns an abstention response instead of generating an unsupported answer.

## Architecture

```text
User
 |
 v
Next.js Application
 |
 +-- Supabase Authentication
 |
 +-- Document Management
 |     |
 |     +-- Supabase Storage
 |     +-- Text Extraction
 |     +-- Document Chunking
 |     +-- Gemini Embeddings
 |
 +-- Conversational Interface
       |
       +-- Question Embedding
       |
       +-- Supabase Vector Search
       |
       +-- Relevant Document Chunks
       |
       +-- Gemini Answer Generation
       |
       +-- Source Citations
       |
       +-- Conversation Persistence
```

## Project Structure

```text
team-knowledge-copilot/
|
+-- app/
|   +-- api/
|   |   +-- conversations/
|   |   +-- documents/
|   |   +-- messages/
|   |   +-- search/
|   +-- auth/
|   +-- page.tsx
|
+-- components/
|   +-- dashboard.tsx
|
+-- lib/
|   +-- ai/
|   |   +-- answer.ts
|   |   +-- gemini.ts
|   +-- documents/
|   |   +-- processing.ts
|   +-- embeddings/
|   |   +-- provider.ts
|   |   +-- gemini-provider.ts
|   |   +-- mock-provider.ts
|   +-- search/
|   +-- supabase/
|
+-- .prettierrc.json
+-- .prettierignore
+-- package.json
+-- vitest.config.mts
+-- README.md
```

## Getting Started

### Prerequisites

- Node.js
- npm
- A Supabase project
- A Google Gemini API key

### 1. Clone the repository

```bash
git clone https://github.com/shimaah/team-knowledge-copilot.git

cd team-knowledge-copilot
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create a `.env.local` file in the project root:

```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_key
GEMINI_API_KEY=your_gemini_api_key
```

Replace the placeholders with your own credentials.

Never commit `.env.local` or expose API keys in client-side code.

### 4. Configure Supabase

The application requires:

- Supabase Authentication with email/password enabled.
- PostgreSQL tables for documents, document chunks, conversations, messages, and AI interaction logs.
- The pgvector extension and the `match_document_chunks` RPC function.
- A private Storage bucket named `knowledge-documents`.
- Appropriate Row Level Security policies and storage ownership policies.

The database and storage policies must enforce user-level data isolation.

### 5. Start the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Testing and Code Quality

Run the following commands from the project root.

**Run automated tests:**

```bash
npm test
```

**Run ESLint:**

```bash
npm run lint
```

**Check production build:**

```bash
npm run build
```

**Format project files:**

```bash
npm run format
```

**Verify formatting:**

```bash
npm run format:check
```

## Deployment

The application is deployed on Vercel.

**Production URL:** [https://team-knowledge-copilot.vercel.app](https://team-knowledge-copilot.vercel.app)

To deploy your own instance:

1. Push the repository to GitHub.
2. Import the repository into Vercel.
3. Configure the required environment variables.
4. Deploy the Next.js application.
5. Configure the Supabase authentication Site URL and allowed redirect URLs for your production domain.

## Security Considerations

- Supabase authentication protects application access.
- API routes authenticate requests and validate user ownership.
- Row Level Security protects user-specific database records.
- Storage access is restricted through ownership policies.
- Gemini API credentials remain server-side.
- Uploaded documents are stored in a private Supabase Storage bucket.
- The application validates document types and upload sizes.

## Limitations and Future Improvements

Potential future improvements include:

- More comprehensive retrieval evaluation across larger document collections.
- Expanded document format support.
- Improved retrieval ranking and relevance tuning.
- More detailed monitoring and evaluation dashboards.
- Expanded automated test coverage.
- Additional production observability.

## License

This project was developed as part of an AI learning-track final project.
