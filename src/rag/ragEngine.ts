import { KNOWLEDGE_CHUNKS, KnowledgeCategory, KnowledgeChunk, KnowledgeLink } from "./knowledgeBase";

export interface RetrievedChunk {
  chunk: KnowledgeChunk;
  score: number;
  confidence: number;
  bm25Score: number;
  vectorScore: number;
  matchedTerms: string[];
}

export interface RagResult {
  answer: string;
  retrieved: RetrievedChunk[];
  links: KnowledgeLink[];
  mode: "workers-ai" | "local-hybrid-rag";
  model?: string;
  latencyMs: number;
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

const VECTOR_DIM = 384;
const BM25_K1 = 1.4;
const BM25_B = 0.65;

const STOP_WORDS = new Set([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "by",
  "can",
  "did",
  "do",
  "does",
  "for",
  "from",
  "give",
  "had",
  "has",
  "have",
  "he",
  "her",
  "him",
  "his",
  "how",
  "i",
  "in",
  "is",
  "it",
  "its",
  "know",
  "me",
  "my",
  "of",
  "on",
  "or",
  "please",
  "she",
  "tell",
  "that",
  "the",
  "their",
  "them",
  "they",
  "this",
  "to",
  "us",
  "was",
  "what",
  "when",
  "where",
  "which",
  "who",
  "why",
  "with",
  "you",
  "your",
]);

const QUERY_EXPANSIONS: Record<string, string[]> = {
  fawaad: ["fawad", "mir"],
  mir: ["fawad", "fawaad"],
  uni: ["university", "lpu", "education", "bca"],
  college: ["university", "lpu", "education", "bca", "d1p2613"],
  collage: ["university", "lpu", "education", "bca"],
  degree: ["bca", "education", "lpu", "harvard", "masters"],
  study: ["education", "bca", "lpu", "harvard", "prerequisites"],
  studying: ["education", "bca", "lpu", "d1p2613"],
  masters: ["harvard", "software", "engineering", "prerequisite", "4", "6"],
  ms: ["harvard", "masters", "software", "engineering"],
  mail: ["email", "mirfawad556@gmail.com", "contact"],
  email: ["mirfawad556@gmail.com", "contact"],
  insta: ["instagram", "mir._.fawad", "contact"],
  ig: ["instagram", "mir._.fawad"],
  gh: ["github", "mirfawad556"],
  social: ["github", "linkedin", "instagram", "email", "contact"],
  socials: ["github", "linkedin", "instagram", "email", "contact"],
  reach: ["contact", "email", "linkedin", "github", "instagram"],
  hire: ["career", "software", "engineer", "full-stack", "ai", "contact"],
  job: ["career", "objective", "full-stack", "ai", "neetcode"],
  work: ["projects", "skills", "career", "picknwear", "psm"],
  resume: ["profile", "education", "skills", "projects", "certifications", "career"],
  cv: ["profile", "education", "skills", "projects", "certifications", "career"],
  portfolio: ["3d", "interactive", "developer", "portfolio", "antigravity"],
  website: ["portfolio", "picknwear", "websites"],
  ecommerce: ["picknwear", "picknwear.org", "mongodb", "cloudinary", "vercel", "cloudflare"],
  shop: ["picknwear", "picknwear.org"],
  drilling: ["psm", "oil", "india", "pgvector", "langchain", "gemini", "fastapi"],
  oil: ["psm", "drilling", "oil india limited"],
  well: ["psm", "drilling", "nearby-wells"],
  wells: ["psm", "drilling", "nearby-wells"],
  bot: ["robot", "arduino", "line follower", "tcrt5000", "tb6612fng"],
  robot: ["arduino", "nano", "line follower", "tcrt5000", "tb6612fng", "embedded"],
  robotics: ["arduino", "nano", "line follower", "tcrt5000", "tb6612fng"],
  hardware: ["arduino", "nano", "tcrt5000", "tb6612fng", "line follower"],
  typing: ["trackspeed", "cs50p", "cli", "python"],
  career: ["objective", "cycr", "crack", "full-stack", "ai", "neetcode"],
  dsa: ["neetcode", "150", "algorithms", "career"],
  llm: ["rag", "ollama", "langchain", "gemini", "ai"],
  llms: ["rag", "ollama", "langchain", "gemini", "ai"],
  ai: ["rag", "langchain", "gemini", "machine learning", "generative ai", "ollama", "psm"],
  certs: ["certifications", "cs50p", "mosh", "ibm", "credly"],
  cert: ["certifications", "cs50p", "mosh", "ibm", "credly"],
  certificate: ["certifications", "cs50p", "mosh", "ibm", "credly"],
  certificates: ["certifications", "cs50p", "mosh", "ibm", "credly"],
  contest: ["hackathons", "competitions", "sih", "code flux", "prompt-a-thon"],
  hack: ["hackathons", "sih", "code flux", "code 2026", "tech4society"],
  game: ["office stealth", "browser game", "paper", "cctv"],
  atm: ["htp bank", "python cli", "additional"],
  cinema: ["ticket booking", "python cli", "additional"],
  bus: ["digital campus bus pass", "transit"],
  tech: ["skills", "languages", "frontend", "backend", "databases"],
  stack: ["skills", "languages", "frontend", "backend", "databases", "projects"],
};

const GREETING_RE = /^(hi|hey|hello|yo|yoo+|sup|hola|namaste|assalamu\s*alaikum|salam|good\s*(morning|afternoon|evening))[\s!?.]*$/i;

function fnv1aHash(str: string, seed = 2166136261): number {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function tokenize(text: string): string[] {
  const normalized = text
    .toLowerCase()
    .replace(/c\+\+/g, " cpp ")
    .replace(/c#/g, " csharp ")
    .replace(/next\.js/g, " nextjs ")
    .replace(/picknwear\.org/g, " picknwear org ")
    .replace(/mir\._\.fawad/g, " mir_fawad instagram ")
    .replace(/[^\w@.+-]+/g, " ")
    .trim();

  if (!normalized) return [];
  return normalized
    .split(/\s+/)
    .map((tok) => tok.replace(/^[.+-]+|[.+-]+$/g, ""))
    .filter((tok) => tok.length > 0 && !STOP_WORDS.has(tok));
}

function expandTokens(rawTokens: string[]): string[] {
  const out = new Set(rawTokens);
  for (const tok of rawTokens) {
    const extra = QUERY_EXPANSIONS[tok];
    if (extra) {
      for (const e of extra) {
        for (const sub of tokenize(e)) {
          out.add(sub);
        }
      }
    }
  }
  return Array.from(out);
}

function buildCharTrigramVector(text: string, tokens: string[]): Float32Array {
  const vec = new Float32Array(VECTOR_DIM);
  const clean = ` ${text.toLowerCase().replace(/\s+/g, " ").trim()} `;

  for (let i = 0; i <= clean.length - 3; i++) {
    const tri = clean.slice(i, i + 3);
    const idx = fnv1aHash(tri, 2166136261) % VECTOR_DIM;
    const sign = (fnv1aHash(tri, 1315423911) & 1) === 0 ? 1 : -1;
    vec[idx] += sign * 0.45;
  }

  for (const tok of tokens) {
    const idx = fnv1aHash(`tok:${tok}`, 2166136261) % VECTOR_DIM;
    const sign = (fnv1aHash(`tok:${tok}`, 97531) & 1) === 0 ? 1 : -1;
    vec[idx] += sign * 1.45;
  }

  let normSq = 0;
  for (let i = 0; i < VECTOR_DIM; i++) {
    normSq += vec[i] * vec[i];
  }
  const norm = Math.sqrt(normSq);
  if (norm > 1e-8) {
    for (let i = 0; i < VECTOR_DIM; i++) {
      vec[i] /= norm;
    }
  }
  return vec;
}

function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  let dot = 0;
  for (let i = 0; i < VECTOR_DIM; i++) {
    dot += a[i] * b[i];
  }
  return Math.max(0, dot);
}

interface IndexedChunk {
  chunk: KnowledgeChunk;
  termFreq: Map<string, number>;
  docLen: number;
  weightedText: string;
  vector: Float32Array;
  entityLower: string[];
  keywordLower: string[];
}

const INDEXED_CHUNKS: IndexedChunk[] = (() => {
  const docs: IndexedChunk[] = KNOWLEDGE_CHUNKS.map((chunk) => {
    const weightedText = [
      chunk.title,
      chunk.title,
      chunk.summary,
      chunk.entities.join(" "),
      chunk.entities.join(" "),
      chunk.keywords.join(" "),
      chunk.highlights.join(" "),
      chunk.content,
    ].join(" ");

    const tokens = tokenize(weightedText);
    const termFreq = new Map<string, number>();
    for (const tok of tokens) {
      termFreq.set(tok, (termFreq.get(tok) ?? 0) + 1);
    }

    return {
      chunk,
      termFreq,
      docLen: tokens.length,
      weightedText: weightedText.toLowerCase(),
      vector: buildCharTrigramVector(
        `${chunk.title} ${chunk.summary} ${chunk.entities.join(" ")} ${chunk.keywords.join(" ")} ${chunk.content}`,
        tokens
      ),
      entityLower: chunk.entities.map((e) => e.toLowerCase()),
      keywordLower: chunk.keywords.map((k) => k.toLowerCase()),
    };
  });

  return docs;
})();

const AVG_DOC_LEN =
  INDEXED_CHUNKS.reduce((acc, d) => acc + d.docLen, 0) / Math.max(1, INDEXED_CHUNKS.length);

const DOC_FREQ = (() => {
  const df = new Map<string, number>();
  for (const doc of INDEXED_CHUNKS) {
    for (const term of doc.termFreq.keys()) {
      df.set(term, (df.get(term) ?? 0) + 1);
    }
  }
  return df;
})();

function isBroadOverviewQuery(query: string): boolean {
  const clean = query.trim().toLowerCase();
  if (
    /\b(psm|picknwear|cycr|trackspeed|arduino|line follower|cli|bus pass|stealth|lpu|harvard|d1p2613|sih|code flux|prompt|cert|contact|email|github|linkedin|instagram|career|neetcode|objective|ollama|pgvector|langchain|gemini|fastapi|django)\b/.test(
      clean
    )
  ) {
    return false;
  }
  return /^(who is (mir|mir fawad|mir fawaad|he)|tell me about (mir|mir fawad|mir fawaad|him|yourself)|about mir|overview|summary|summarize|introduce (mir|yourself)|bio|background|resume|cv|.*(all|his|list|show|what are).*projects.*|.*(all|his|list|show|what are).*(skills|tech stack).*)[\s?!.]*$/i.test(
    clean
  );
}

export function retrieveKnowledge(query: string, topK = 4): RetrievedChunk[] {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const rawTokens = tokenize(trimmed);
  const expandedTokens = expandTokens(rawTokens);
  const queryLower = trimmed.toLowerCase();
  const queryVec = buildCharTrigramVector(trimmed, expandedTokens);
  const N = INDEXED_CHUNKS.length;

  const scored = INDEXED_CHUNKS.map((doc) => {
    let bm25 = 0;
    const matchedTerms: string[] = [];

    for (const term of expandedTokens) {
      const tf = doc.termFreq.get(term) ?? 0;
      if (tf <= 0) continue;

      const isOriginal = rawTokens.includes(term);
      const df = DOC_FREQ.get(term) ?? 0;
      const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
      const denom = tf + BM25_K1 * (1 - BM25_B + BM25_B * (doc.docLen / Math.max(1, AVG_DOC_LEN)));
      const termScore = idf * ((tf * (BM25_K1 + 1)) / denom);

      bm25 += termScore * (isOriginal ? 1.0 : 0.45);
      if (isOriginal) {
        matchedTerms.push(term);
      }
    }

    let entityBonus = 0;
    for (const ent of doc.entityLower) {
      if (ent.length >= 2 && queryLower.includes(ent)) {
        entityBonus += ent.length >= 5 ? 3.2 : 1.6;
        if (!matchedTerms.includes(ent)) matchedTerms.push(ent);
      }
    }
    for (const kw of doc.keywordLower) {
      if (kw.includes(" ") && queryLower.includes(kw)) {
        entityBonus += 2.0;
      }
    }

    const vectorScore = cosineSimilarity(queryVec, doc.vector);
    return {
      doc,
      bm25Score: bm25 + entityBonus,
      vectorScore,
      matchedTerms: matchedTerms.slice(0, 6),
    };
  });

  // Compute Reciprocal Rank Fusion (RRF) combined with continuous hybrid relevance
  const byBm25 = [...scored].sort((a, b) => b.bm25Score - a.bm25Score);
  const byVec = [...scored].sort((a, b) => b.vectorScore - a.vectorScore);

  const bm25Rank = new Map<string, number>();
  const vecRank = new Map<string, number>();
  byBm25.forEach((item, idx) => bm25Rank.set(item.doc.chunk.id, idx + 1));
  byVec.forEach((item, idx) => vecRank.set(item.doc.chunk.id, idx + 1));

  const maxBm25 = Math.max(1, byBm25[0]?.bm25Score ?? 1);

  const fused: RetrievedChunk[] = scored.map((item) => {
    const rBm25 = bm25Rank.get(item.doc.chunk.id) ?? N;
    const rVec = vecRank.get(item.doc.chunk.id) ?? N;
    const rrf = 1 / (8 + rBm25) + 0.85 / (8 + rVec);
    const normBm25 = item.bm25Score / maxBm25;
    const hybrid = normBm25 * 0.62 + item.vectorScore * 0.28 + rrf * 1.4;
    const confidence = Math.min(
      0.99,
      Math.max(0.18, Number((normBm25 * 0.56 + item.vectorScore * 0.43).toFixed(2)))
    );

    return {
      chunk: item.doc.chunk,
      score: hybrid,
      confidence,
      bm25Score: item.bm25Score,
      vectorScore: item.vectorScore,
      matchedTerms: item.matchedTerms,
    };
  });

  fused.sort((a, b) => b.score - a.score);

  const limit = isBroadOverviewQuery(trimmed) ? Math.max(topK, 6) : topK;
  return fused.slice(0, limit);
}

function collectLinks(retrieved: RetrievedChunk[]): KnowledgeLink[] {
  const seen = new Set<string>();
  const links: KnowledgeLink[] = [];
  for (const r of retrieved) {
    for (const link of r.chunk.links ?? []) {
      if (!seen.has(link.url)) {
        seen.add(link.url);
        links.push(link);
      }
    }
  }
  return links;
}

function findChunksByCategory(cat: KnowledgeCategory): KnowledgeChunk[] {
  return KNOWLEDGE_CHUNKS.filter((c) => c.category === cat);
}

export function buildSystemPromptForLLM(retrieved: RetrievedChunk[]): string {
  const contextBlocks = retrieved
    .map(
      (r, idx) =>
        `[${idx + 1}] (${r.chunk.id} | ${r.chunk.title} | match ${(r.confidence * 100).toFixed(0)}%)\n${r.chunk.content}\nHighlights:\n- ${r.chunk.highlights.join("\n- ")}`
    )
    .join("\n\n");

  return [
    "You are the embedded Neural RAG Assistant inside Mir Fawad's 3D developer portfolio cube.",
    "Answer the visitor's question concisely, accurately, and confidently using ONLY the retrieved knowledge chunks below.",
    "Rules:",
    "- Never invent GPA, grades, unreleased employers, dates, salaries, or facts not explicitly stated in the retrieved chunks.",
    "- If the user asks something outside Mir Fawad's dossier or missing from the retrieved context, clearly say what is not listed in Mir Fawad's knowledge base and offer relevant verified details you DO have.",
    "- Use crisp bullet points or short paragraphs so the answer reads cleanly inside a compact floating HUD chat drawer.",
    "- Mention exact project names, technologies, credentials, and URLs when relevant.",
    "",
    "RETRIEVED CONTEXT:",
    contextBlocks,
  ].join("\n");
}

export function synthesizeGroundedAnswer(query: string, retrieved: RetrievedChunk[]): RagResult {
  const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
  const trimmed = query.trim();

  if (GREETING_RE.test(trimmed)) {
    const profile = KNOWLEDGE_CHUNKS[0];
    const contact = KNOWLEDGE_CHUNKS[1];
    return {
      answer:
        `Hey! I'm Mir Fawad's Neural RAG Cube — indexed with his full profile, projects, tech stack, education, certifications, and hackathons.\n\n` +
        `${profile.summary}\n\n` +
        `Ask me anything — for example about **PSM (Oil India Limited)**, **PickNwear.org**, his **LPU BCA & Harvard MS goal**, **Arduino Line Follower Robot**, or his **contact links**.`,
      retrieved: [
        { chunk: profile, score: 1, confidence: 0.96, bm25Score: 1, vectorScore: 0.9, matchedTerms: ["mir fawad"] },
        { chunk: contact, score: 0.8, confidence: 0.82, bm25Score: 0.6, vectorScore: 0.7, matchedTerms: ["profile"] },
      ],
      links: contact.links ?? [],
      mode: "local-hybrid-rag",
      latencyMs: Math.max(1, Math.round((typeof performance !== "undefined" ? performance.now() : Date.now()) - t0)),
    };
  }

  const NAME_ONLY_TOKENS = new Set([
    "mir",
    "fawad",
    "fawaad",
    "fawads",
    "fawaads",
    "mir fawad",
    "mir fawaad",
    "his",
    "him",
    "he",
    "favorite",
    "much",
    "many",
  ]);
  const nonNameQueryTokens = tokenize(trimmed).filter((t) => !NAME_ONLY_TOKENS.has(t));
  const top = retrieved[0];
  const nonNameMatched = retrieved.some((r) =>
    r.matchedTerms.some((m) => !NAME_ONLY_TOKENS.has(m))
  );
  const hasRealMatch = Boolean(
    top &&
      (nonNameQueryTokens.length === 0
        ? top.bm25Score > 0.35
        : nonNameMatched)
  );

  if (!hasRealMatch) {
    return {
      answer:
        `I searched Mir Fawad's indexed knowledge base, and that specific topic isn't listed in his portfolio dossier.\n\n` +
        `Here's what I can answer accurately from his verified RAG store:\n` +
        `• **Profile & Education** (LPU BCA Section D1P2613, Harvard MS 4/6 prerequisites)\n` +
        `• **Projects** (PickNwear.org, PSM Drilling Intelligence, 3D Portfolio, CYCR, TrackSpeed, Line Follower Robot, CLI Suite)\n` +
        `• **Skills & Stack** (10 languages, React/Next.js, FastAPI/Django, RAG/LangChain/Gemini/Ollama, Supabase pgvector/MongoDB, Arduino)\n` +
        `• **Certifications, Hackathons & Contact** (CS50P, IBM GenAI, SIH, Code Flux 2026, GitHub/LinkedIn/Email)`,
      retrieved: retrieved.slice(0, 2),
      links: KNOWLEDGE_CHUNKS[1].links ?? [],
      mode: "local-hybrid-rag",
      latencyMs: Math.max(1, Math.round((typeof performance !== "undefined" ? performance.now() : Date.now()) - t0)),
    };
  }

  // Broad overview queries -> synthesize cohesive multi-domain dossier summary
  if (isBroadOverviewQuery(trimmed)) {
    const queryLower = trimmed.toLowerCase();
    if (queryLower.includes("projects")) {
      const projectChunks = findChunksByCategory("projects");
      const lines = projectChunks.map((c) => `• **${c.title}** — ${c.summary}`).join("\n");
      return {
        answer:
          `Mir Fawad has completed **5+ custom websites and web applications** along with AI, CLI, and embedded robotics builds:\n\n${lines}`,
        retrieved: projectChunks.slice(0, 5).map((chunk, i) => ({
          chunk,
          score: 1 - i * 0.08,
          confidence: Math.max(0.76, 0.96 - i * 0.04),
          bm25Score: 1,
          vectorScore: 0.85,
          matchedTerms: ["projects"],
        })),
        links: collectLinks(
          projectChunks.map((chunk) => ({
            chunk,
            score: 1,
            confidence: 0.9,
            bm25Score: 1,
            vectorScore: 0.8,
            matchedTerms: [],
          }))
        ),
        mode: "local-hybrid-rag",
        latencyMs: Math.max(1, Math.round((typeof performance !== "undefined" ? performance.now() : Date.now()) - t0)),
      };
    }

    if (queryLower.includes("skills") || queryLower.includes("tech stack")) {
      const skillChunks = findChunksByCategory("skills");
      const lines = skillChunks.map((c) => `• **${c.title}**: ${c.summary}`).join("\n");
      return {
        answer: `Here is Mir Fawad's full technical stack across software, AI/ML, cloud, and hardware:\n\n${lines}`,
        retrieved: skillChunks.map((chunk, i) => ({
          chunk,
          score: 1 - i * 0.08,
          confidence: Math.max(0.8, 0.96 - i * 0.04),
          bm25Score: 1,
          vectorScore: 0.85,
          matchedTerms: ["skills"],
        })),
        links: [],
        mode: "local-hybrid-rag",
        latencyMs: Math.max(1, Math.round((typeof performance !== "undefined" ? performance.now() : Date.now()) - t0)),
      };
    }

    const overviewChunks = [
      KNOWLEDGE_CHUNKS[0], // profile
      KNOWLEDGE_CHUNKS[2], // education
      KNOWLEDGE_CHUNKS[8], // PSM
      KNOWLEDGE_CHUNKS[7], // PickNwear
      KNOWLEDGE_CHUNKS[16], // career
    ];
    return {
      answer:
        `**Mir Fawad** (stylized *Mir Fawaad*) is a full-stack web developer, AI/ML builder, and 1st-year **BCA** student at **Lovely Professional University (LPU)** (Section **D1P2613**), based between Srinagar and Jalandhar/Phagwara, India.\n\n` +
        `• **Track Record**: Shipped **5+ custom websites/web apps** including **PickNwear (picknwear.org)** and the AI-powered **PSM — Drilling Intelligence Platform** for Oil India Limited.\n` +
        `• **Core Stack**: Python, TypeScript/JS, React/Next.js, FastAPI/Django, RAG (LangChain, Gemini API, Ollama, Supabase pgvector), MongoDB Atlas, Cloudflare, and Arduino robotics.\n` +
        `• **Credentials & Path**: Harvard CS50P, IBM Generative AI (Credly Verified), Code with Mosh Python, ML with Python — plus **4/6 prerequisites** completed for **Harvard's online MS in Software Engineering**.\n` +
        `• **Target**: Full-stack & AI engineering roles; focused on NeetCode 150 DSA, Python OOP, and production RAG/LLM workflows.`,
      retrieved: overviewChunks.map((chunk, i) => ({
        chunk,
        score: 1 - i * 0.08,
        confidence: Math.max(0.78, 0.97 - i * 0.04),
        bm25Score: 1,
        vectorScore: 0.85,
        matchedTerms: ["mir fawad", "overview"],
      })),
      links: KNOWLEDGE_CHUNKS[1].links ?? [],
      mode: "local-hybrid-rag",
      latencyMs: Math.max(1, Math.round((typeof performance !== "undefined" ? performance.now() : Date.now()) - t0)),
    };
  }

  // Focused grounded response built from top retrieved chunks
  const primary = retrieved[0];
  const secondary = retrieved.filter(
    (r, i) => i > 0 && (r.bm25Score >= primary.bm25Score * 0.42 || r.confidence >= 0.56)
  ).slice(0, 2);

  const parts: string[] = [primary.chunk.content];

  if (primary.chunk.highlights.length > 0) {
    parts.push(
      primary.chunk.highlights.map((h) => `• ${h}`).join("\n")
    );
  }

  if (secondary.length > 0) {
    const relatedLines = secondary.map((s) => `• **${s.chunk.title}**: ${s.chunk.summary}`);
    parts.push(`**Related from Mir's dossier:**\n${relatedLines.join("\n")}`);
  }

  const endTime = typeof performance !== "undefined" ? performance.now() : Date.now();
  return {
    answer: parts.join("\n\n"),
    retrieved: [primary, ...secondary],
    links: collectLinks([primary, ...secondary]),
    mode: "local-hybrid-rag",
    latencyMs: Math.max(1, Math.round(endTime - t0)),
  };
}
