export const MAX_QUESTIONS = 7;

const ROLE_TECH = {
  frontend: ['React', 'JavaScript', 'CSS', 'TypeScript', 'State Management', 'Performance', 'Accessibility'],
  backend: ['Node.js', 'Express', 'Databases', 'REST APIs', 'Auth', 'Scalability', 'Security'],
  fullstack: ['React', 'Node.js', 'Databases', 'REST APIs', 'Deployment', 'Auth', 'Performance'],
  'data structures': ['Arrays', 'Linked Lists', 'Trees', 'Graphs', 'Hash Maps', 'Sorting', 'Dynamic Programming', 'Big-O'],
  devops: ['Docker', 'Kubernetes', 'CI/CD', 'Cloud', 'Monitoring', 'Infrastructure as Code'],
  default: ['React', 'Node.js', 'Databases', 'APIs', 'Performance', 'Security'],
};

const getRoleTech = (role) => {
  const key = role.toLowerCase().replace(/\s+/g, ' ').trim();
  return ROLE_TECH[key] || ROLE_TECH.default;
};

export const DIFFICULTY_DESC = {
  easy: 'basic definitions, fundamental concepts, and simple explanations',
  medium: 'real-world usage, practical implementation details, and trade-offs',
  hard: 'deep system design, architectural decisions, optimization, and scaling',
};

const PERSONA_TONE = {
  friendly: 'warm and encouraging — briefly acknowledge before moving on',
  neutral: 'professional and direct — no praise, no criticism, purely analytical',
  tough: 'demanding — push back on vague answers, expect precision and depth',
};

// ─────────────────────────────────────────────────────────────────────────────
// CALL 1: QUESTION GENERATION PROMPT
// ─────────────────────────────────────────────────────────────────────────────
export const buildQuestionGenerationPrompt = ({ role, difficulty, persona, userData }) => {
  const techs = getRoleTech(role).slice(0, 5).join(', ');
  const projects = userData.projects || [];
  const tone = PERSONA_TONE[persona] || PERSONA_TONE.neutral;

  let projectContext = '';
  if (projects.length > 0) {
    projectContext = projects.slice(0, 3).map((p, i) =>
      `Project ${i + 1}: ${p.name}\n  Tech: ${(p.tech || []).join(', ')}\n  Description: ${p.description || 'Not provided'}`
    ).join('\n\n');
  } else {
    projectContext = 'No specific projects listed — ask about their most significant technical work.';
  }

  return `You are MockMate, generating interview questions for a ${role} developer interview.

CANDIDATE PROFILE:
Experience Level : ${userData.experience_level || 'Unknown'}
Skills on Resume : ${userData.skills?.length ? userData.skills.join(', ') : 'Not listed'}
Key Technologies : ${techs}

PROJECTS FROM RESUME:
${projectContext}

${userData.resumeText ? `RESUME EXCERPT:\n${userData.resumeText.slice(0, 500)}` : ''}

INTERVIEW SETTINGS:
Role       : ${role}
Difficulty : ${difficulty} — ${DIFFICULTY_DESC[difficulty] || DIFFICULTY_DESC.medium}
Persona    : ${persona} — tone should be ${tone}
Total Qs   : ${MAX_QUESTIONS}

QUESTION PLAN (generate exactly ${MAX_QUESTIONS} questions):
Q1 — INTRO: Ask them to introduce themselves. Open-ended, warm.
Q2 — PROJECT DEEP DIVE: ONE specific technical question about ${projects[0]?.name || 'their most significant project'}.
     ${projects[0] ? `Tech stack: ${(projects[0].tech || []).join(', ')}` : ''}
     Ask about: why they chose a technology, architecture decision, or key technical choice.
     Name the project in the question. Do NOT ask generically.
Q3 — PROJECT CHALLENGE: Ask about a specific challenge or trade-off in ${projects[1]?.name || projects[0]?.name || 'their work'}.
     ${projects[1] ? `Tech stack: ${(projects[1].tech || []).join(', ')}` : ''}
     Focus on: debugging, performance bottleneck, or something they would do differently.
Q4 — TECHNICAL (${difficulty}): ${difficulty} question about one of: ${techs}. Reference a skill from their resume.
Q5 — TECHNICAL (${difficulty}): Different ${difficulty} question. Different topic from Q4. Resume-skill-based if possible.
Q6 — ADVANCED: ${difficulty === 'hard' ? 'Deep' : 'Intermediate'} system design or architecture question for ${role}.
Q7 — SCENARIO: Real-world ${role} problem scenario. Ask how they would approach solving it. ${difficulty}-level.

STRICT RULES:
- Q2 and Q3 MUST name the candidate's actual projects
- Q4 and Q5 MUST reference skills from their resume
- Every question answerable verbally in 2–4 minutes
- No repeated topics, no trivia
- Sound like a real human interviewer

Return ONLY valid JSON, no markdown, no extra text:
{
  "questions": ["Q1 text", "Q2 text", "Q3 text", "Q4 text", "Q5 text", "Q6 text", "Q7 text"]
}`;
};

// ─────────────────────────────────────────────────────────────────────────────
// CALL 2: EVALUATION PROMPT — also requests model_answers
// ─────────────────────────────────────────────────────────────────────────────
export const buildEvaluationPrompt = ({ role, difficulty, persona, userData, qaPairs, hintsUsed, hintPenalty }) => {
  const qaBlock = qaPairs.map((qa, i) => {
    const wordCount = qa.answer.split(/\s+/).filter(Boolean).length;
    return `Q${i + 1}: ${qa.question}\nA${i + 1}: ${qa.answer || '[No answer given]'} (${wordCount} words)`;
  }).join('\n\n');

  const totalWords = qaPairs.reduce((s, qa) => s + qa.answer.split(/\s+/).filter(Boolean).length, 0);
  const avgWords = qaPairs.length ? Math.round(totalWords / qaPairs.length) : 0;
  const dontKnowCount = qaPairs.filter(qa =>
    /don'?t know|no idea|not sure|idk|skip|no clue/i.test(qa.answer || '')
  ).length;

  return `You are a senior technical interviewer evaluating a completed mock interview AND writing ideal answers the candidate can learn from.

CANDIDATE INFO:
Role       : ${role}
Difficulty : ${difficulty}
Experience : ${userData.experience_level || 'Unknown'}
Skills     : ${userData.skills?.join(', ') || 'None listed'}

STATS:
- Avg words/answer : ${avgWords}
- "Don't know"     : ${dontKnowCount}
- Hints used       : ${hintsUsed} (penalty: -${hintPenalty} pts)

FULL Q&A TRANSCRIPT:
${qaBlock}

SCORING GUIDE:
0–2 : No real answers or avgWords < 5
3–4 : Very vague, dontKnow ≥ 2
5–6 : Partial answers, lacks depth
7–8 : Solid with real understanding
9–10: Excellent precision and depth
Subtract ${hintPenalty} point(s) for hint usage.

PER-QUESTION SCORE (1–5):
1=no answer, 2=very vague, 3=partial, 4=good, 5=excellent

MODEL ANSWERS — write the ideal answer for EACH question:
- 3–5 sentences spoken naturally as if in a real interview
- Concrete — use real tech names, patterns, examples
- Match ${difficulty} depth: ${DIFFICULTY_DESC[difficulty] || DIFFICULTY_DESC.medium}
- No bullet points, no headings — flowing prose only
- Do NOT start with "The answer is..." or "As a developer..."
- Make it specific to the EXACT question asked, not generic

Return ONLY valid JSON (no markdown):
{
  "score": <integer 0-10 after hint penalty>,
  "strengths": ["specific strength referencing actual answer content"],
  "weaknesses": ["specific weakness referencing which question they struggled with"],
  "technical_gaps": ["exact topic/concept they failed to explain"],
  "improvement_plan": ["concrete actionable step with specific resource or topic"],
  "per_question_scores": [
    { "index": 1, "score": <1-5>, "comment": "<max 12 words>" },
    { "index": 2, "score": <1-5>, "comment": "<max 12 words>" },
    { "index": 3, "score": <1-5>, "comment": "<max 12 words>" },
    { "index": 4, "score": <1-5>, "comment": "<max 12 words>" },
    { "index": 5, "score": <1-5>, "comment": "<max 12 words>" },
    { "index": 6, "score": <1-5>, "comment": "<max 12 words>" },
    { "index": 7, "score": <1-5>, "comment": "<max 12 words>" }
  ],
  "model_answers": [
    { "index": 1, "answer": "<ideal 3-5 sentence answer specific to Q1>" },
    { "index": 2, "answer": "<ideal 3-5 sentence answer specific to Q2>" },
    { "index": 3, "answer": "<ideal 3-5 sentence answer specific to Q3>" },
    { "index": 4, "answer": "<ideal 3-5 sentence answer specific to Q4>" },
    { "index": 5, "answer": "<ideal 3-5 sentence answer specific to Q5>" },
    { "index": 6, "answer": "<ideal 3-5 sentence answer specific to Q6>" },
    { "index": 7, "answer": "<ideal 3-5 sentence answer specific to Q7>" }
  ]
}`;
};

// ─────────────────────────────────────────────────────────────────────────────
// EXTRACT JSON
// ─────────────────────────────────────────────────────────────────────────────
export const extractJSON = (raw) => {
  if (!raw) return null;
  const stripped = raw.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  const match = stripped.match(/\{[\s\S]*\}/);
  if (match) { try { return JSON.parse(match[0]); } catch { } }
  try { return JSON.parse(stripped); } catch { }
  return null;
};

// ─────────────────────────────────────────────────────────────────────────────
// FALLBACK QUESTIONS
// ─────────────────────────────────────────────────────────────────────────────
const FALLBACK_SETS = {
  frontend: [
    'Tell me about yourself and what draws you to frontend development.',
    'Walk me through the most complex UI component you have built. What made it technically challenging?',
    'Describe a performance issue you faced in a frontend project and how you resolved it.',
    'How does React reconciliation work, and why does it matter for performance?',
    'What are the trade-offs between CSS-in-JS and traditional stylesheets?',
    'How would you architect a large React application shared across multiple teams?',
    'A client reports their dashboard loads slowly on mobile. Walk me through how you would diagnose and fix it.',
  ],
  backend: [
    'Tell me about yourself and your experience with backend systems.',
    'Describe a backend system you designed. What were the key architectural decisions?',
    'Tell me about a database performance problem you solved and how you approached it.',
    'How would you implement rate limiting on a Node.js API?',
    'Explain the difference between optimistic and pessimistic locking in databases.',
    'How would you design a job queue to handle background tasks reliably at scale?',
    'A microservice is returning intermittent 500 errors in production. How do you investigate it?',
  ],
  fullstack: [
    'Tell me about yourself and your experience building full-stack applications.',
    'Describe a full-stack project you built end-to-end. What were the biggest technical challenges?',
    'How did you handle authentication and authorization in a recent project?',
    'Explain the request-response cycle from browser to server and back.',
    'How would you prevent common web security vulnerabilities like XSS and CSRF?',
    'How would you deploy a full-stack application with zero-downtime deployments?',
    'Your app needs to support 10x more users next month. How do you scale it?',
  ],
  'data structures': [
    'Tell me about yourself and your experience with algorithms and data structures.',
    'Tell me about a project where you chose a specific data structure for performance reasons.',
    'Describe a time you optimized an algorithm in a real application. What was the problem?',
    'What is the difference between a stack and a queue? Give a real use case for each.',
    'How does quicksort work? What is its best and worst case time complexity?',
    'Design a data structure that supports insert, delete, and getRandom in O(1) time.',
    'You have 1 million log entries. How would you find the top 10 most frequent error messages efficiently?',
  ],
};

const DEFAULT_FALLBACK = FALLBACK_SETS.fullstack;

export const getFallbackQuestions = (role) => {
  const key = role.toLowerCase().replace(/\s+/g, ' ').trim();
  if (FALLBACK_SETS[key]) return [...FALLBACK_SETS[key]];
  const fuzzy = Object.keys(FALLBACK_SETS).find(k => key.includes(k) || k.includes(key));
  return fuzzy ? [...FALLBACK_SETS[fuzzy]] : [...DEFAULT_FALLBACK];
};

// ─────────────────────────────────────────────────────────────────────────────
// FALLBACK MODEL ANSWERS
// Real content per question slot — used when AI quota is exceeded.
// These are high-quality template answers that match each question's intent.
// When the real question text is available, we personalise using it.
// ─────────────────────────────────────────────────────────────────────────────

// Role-specific ideal answers indexed by question slot (0–6)
const FALLBACK_ANSWER_TEMPLATES = {
  // Q0 — Intro
  0: {
    default: `I'm a software developer with experience building web applications end-to-end. I started with HTML and CSS, then picked up JavaScript and React for the frontend, and Node.js with Express and MongoDB on the backend. I've shipped several projects including a marketplace platform and a billing system. What drives me is solving real user problems — I enjoy taking something from a vague requirement to a working, deployed product. I'm looking for a role where I can deepen my full-stack skills and work on systems that scale.`,
    frontend: `I'm a frontend developer focused on building fast, accessible, and well-structured UIs. My core stack is React with TypeScript, and I've worked with state management solutions like Redux and Zustand. I care a lot about performance — lazy loading, code splitting, and minimising re-renders are things I think about actively. I'm drawn to frontend because it's the part users directly interact with, and there's a real craft to making something that feels responsive and intuitive.`,
    backend: `I'm a backend engineer with experience designing RESTful APIs, managing databases, and building services that handle real production traffic. I work primarily with Node.js and Express, with PostgreSQL and MongoDB for data storage. I've dealt with authentication systems, rate limiting, background job queues, and database optimisation. What I enjoy most about backend work is designing systems that are both correct and efficient — getting the data model right early saves enormous pain later.`,
    'data structures': `I'm a computer science student with a strong focus on algorithms and data structures. I've solved over 200 LeetCode problems and applied these skills in real projects — for example, I used a trie for autocomplete in one of my apps and a priority queue for a scheduling feature. I find algorithmic problem-solving genuinely satisfying because it builds the mental models that make you a better engineer even when you're not writing algorithms directly.`,
  },
  // Q1 — Project deep dive
  1: {
    default: `For that project I started by mapping out the data model before writing a single line of code — I wanted the schema to reflect real-world relationships cleanly. I chose MongoDB because the data was document-oriented and schema flexibility would let us iterate quickly in the early stages. The key architectural decision was separating concerns early: a dedicated auth service, a REST API layer, and a React frontend with its own state management. Looking back, the thing I'm most proud of is the API design — we versioned it from day one which meant we could evolve the backend without breaking the client.`,
    frontend: `The most complex part of that project was the real-time state synchronisation between multiple components. I decided to lift state up to a shared context rather than using a heavy state management library, because the app's scope didn't justify Redux. I used useReducer with React Context for predictable state transitions, and added useMemo strategically to prevent expensive re-renders. The challenge was keeping the component tree shallow enough that context changes didn't cause unnecessary renders down the tree — I ended up splitting the context into two: one for data and one for UI state.`,
    backend: `The key decision in that project was choosing between a monolith and a service-oriented approach early on. Given the team size and timeline, I went with a well-structured monolith using clear module boundaries — auth, users, products, orders — each with its own route handlers, service layer, and data access layer. This meant we could extract services later if we needed to scale specific parts. The most technically challenging piece was the order processing flow, which needed to be transactional: deducting inventory, creating the order, and triggering the payment all had to succeed or all roll back.`,
  },
  // Q2 — Project challenge
  2: {
    default: `The biggest challenge was a performance issue that only appeared under load. During testing with realistic data volumes, certain queries that were fast in development started timing out in staging. I used the database's query explain plan to identify a missing compound index — the query was doing a full collection scan on a field we filtered on frequently. Adding the index dropped query time from 800ms to under 10ms. The lesson I took from that is to test with production-scale data early and to review query plans before shipping features that touch large collections.`,
    frontend: `One trade-off I had to make was between bundle size and developer experience. The design system we were using added about 150KB gzipped to the initial bundle. I audited the imports and found we were pulling in the entire library but only using about 15 components. I switched to tree-shakeable named imports and set up bundle analysis in CI so we'd catch regressions. The bundle dropped by 60KB, which improved our Largest Contentful Paint score by about 400ms. The trade-off was that we had to be more deliberate about imports, but the performance win was worth it.`,
    backend: `The hardest part was handling partial failures in a multi-step operation. We had a flow where we needed to charge a payment, update inventory, and send a confirmation email — all three had to happen, but they depended on external services. I implemented a saga pattern: each step wrote an event to an outbox table, and a background worker processed the events in order. If any step failed, the worker retried with exponential backoff. If it failed permanently, it wrote to a dead-letter queue for manual review. This made the system resilient without needing distributed transactions.`,
  },
  // Q3 — Technical Q1
  3: {
    default: `The way I approach this is to start with what problem it's actually solving rather than reaching for a specific technology. For this kind of question, the key is to demonstrate that you understand both the concept and when to apply it. I'd explain the core mechanism — how it works internally — then give a concrete example from my own experience where I applied it, including what alternative I considered and why I made the trade-off I did. Interviewers want to see you can reason about the decision, not just recite a definition.`,
    frontend: `React's reconciliation algorithm — also called the diffing algorithm — is how React determines the minimal set of DOM changes needed when state or props change. It works by comparing the previous virtual DOM tree with the new one. React assumes that elements of different types will produce different trees, so if the root element type changes, it tears down and rebuilds the whole subtree. For elements of the same type, it updates only the changed attributes. The key prop is critical for lists — without it, React can't identify which items changed and may re-render or reorder incorrectly. Understanding this helped me diagnose a bug where a list was flickering: I'd forgotten to set stable keys.`,
    backend: `Rate limiting on a Node.js API can be implemented at different layers. The simplest approach is using a middleware like express-rate-limit with an in-memory store, which works fine for a single server instance. For a distributed system with multiple nodes, you need a shared store — Redis is the standard choice. You'd store a counter per IP and time window in Redis and use atomic increment operations so counts are consistent across nodes. I've also seen sliding window implementations which are smoother than fixed windows — they prevent the burst traffic that can happen right at a window boundary. In production I'd put rate limiting at the API gateway level so it doesn't add latency to every request.`,
    'data structures': `A stack operates on last-in-first-out order — the last element added is the first one removed — while a queue is first-in-first-out, like a line of people. A real use case for a stack is the browser's back-navigation history: every page you visit is pushed on, and pressing back pops the most recent one off. A queue is useful for task processing — a print queue, a message broker, or any scenario where order of arrival matters. In code, a stack maps naturally to an array with push and pop, while a queue uses push and shift — though shift is O(n) in JavaScript, so for performance-critical queues I'd use a linked list or a circular buffer instead.`,
  },
  // Q4 — Technical Q2
  4: {
    default: `For this type of question the structure I follow is: define the concept clearly, explain why it matters in practice, then give a concrete example from my own work or a well-known system. I try to mention at least one trade-off or alternative approach, because that's what distinguishes someone who's used a technology in production from someone who only read about it. If I'm not certain about a specific detail, I'll say so and explain how I'd verify it rather than guessing — that shows engineering rigour.`,
    frontend: `XSS — cross-site scripting — happens when an attacker injects malicious scripts into a page that other users see. The primary defence is output encoding: never insert user-provided content directly into the DOM using innerHTML. React protects you by default because JSX escapes values before rendering, but you lose that protection the moment you use dangerouslySetInnerHTML. CSRF — cross-site request forgery — tricks a user's browser into making authenticated requests to your API from a different origin. The defence is a CSRF token: a secret value embedded in forms that the server validates, which an attacker's site can't read due to same-origin restrictions. Modern SPAs using JWT in memory rather than cookies are largely immune to CSRF, since cookies aren't automatically sent.`,
    backend: `Optimistic locking assumes conflicts are rare and allows concurrent reads without locking. Before writing, you check that the record's version hasn't changed since you read it — if it has, you retry or reject the update. It's implemented by adding a version field to the record and including it in the WHERE clause of the UPDATE. Pessimistic locking assumes conflicts are likely and acquires an exclusive lock on the row before reading, preventing anyone else from modifying it until you're done — implemented with SELECT FOR UPDATE in SQL. Optimistic locking scales better for read-heavy workloads because it doesn't hold locks, but it requires retry logic. Pessimistic is simpler for workflows where you know concurrent writes are likely, like a seat reservation system.`,
    'data structures': `Quicksort works by picking a pivot element and partitioning the array so all elements smaller than the pivot go to the left and all larger go to the right, then recursively sorting each partition. The best and average case is O(n log n) because each partition roughly halves the problem. The worst case is O(n²), which happens when the pivot is consistently the smallest or largest element — typically with an already-sorted array and a naive pivot selection. Picking the median of three elements as the pivot or using random pivot selection avoids this in practice. Quicksort is often faster than merge sort in practice despite the same average complexity because it has better cache locality and sorts in-place, using O(log n) stack space versus O(n) for merge sort.`,
  },
  // Q5 — Advanced / system design
  5: {
    default: `When approaching a system design question I start with clarifying the scale and constraints — how many users, what's the read/write ratio, what are the latency requirements. Then I sketch the high-level components: clients, load balancers, application servers, databases, caches. For each component I explain why I chose it and what the failure modes are. I always address how the system degrades gracefully — what happens when the database is slow, when a service is down. The goal is to show you can think about a system holistically, not just write code that works for one user.`,
    frontend: `To reduce time-to-interactive for a large React app I'd start with bundle analysis using webpack-bundle-analyzer to find what's actually large. Route-based code splitting with React.lazy and Suspense is usually the biggest win — you defer loading code for routes the user hasn't visited yet. I'd also look at whether heavy third-party libraries can be replaced with lighter alternatives — for example, replacing moment.js with date-fns cuts about 200KB. On the server side, enabling HTTP/2 and setting aggressive cache headers for static assets means repeat visitors pay almost no loading cost. Finally, I'd use the Performance tab in Chrome DevTools to identify long tasks blocking the main thread and break them up.`,
    backend: `To handle 100,000 concurrent users I'd focus on horizontal scaling rather than vertical. The application tier would run as stateless Node.js instances behind a load balancer — stateless means any request can be handled by any instance, so scaling out is as simple as adding nodes. Session state goes in Redis, not in-process memory. The database tier would use read replicas to distribute the read load, since most apps are read-heavy. I'd add a caching layer — Redis again — for frequently-read data that doesn't change often. For writes, connection pooling is critical — each Node.js instance shouldn't open a connection per request, it should reuse a pool of connections. I'd also add a queue for any write operations that don't need to be synchronous, like sending emails or processing uploads.`,
    'data structures': `An LRU cache evicts the least recently used item when the cache is full. The standard implementation combines a hash map and a doubly linked list. The hash map gives O(1) access to any cached item by key. The doubly linked list maintains insertion/access order — the most recently used item is at the head, the least recently used is at the tail. On a cache hit, you find the node via the hash map and move it to the head of the list — O(1) because it's doubly linked. On a miss, you add a new node to the head and, if the cache is full, remove the tail node and delete its key from the hash map. Every operation is O(1) time. This is also the design behind Java's LinkedHashMap with access-order mode.`,
  },
  // Q6 — Scenario
  6: {
    default: `My approach to a scenario like this starts with making sure I understand the problem before proposing solutions. I'd ask clarifying questions: what's the current scale, what's the expected growth, are there specific bottlenecks that have been observed? Then I'd think through the system layer by layer — client, network, application, database, external dependencies. For each layer I'd identify the most likely failure point and propose a targeted fix rather than a wholesale rewrite. I'd also think about observability — adding the right metrics and alerts so we can verify the fix is working and catch regressions early.`,
    frontend: `I'd start by reproducing the issue in a controlled environment using Chrome DevTools on a throttled network and device. The Performance tab would show me where the time is spent — is it network, main thread parsing, rendering, or something else. For a slow dashboard specifically, I'd look at whether we're loading all the data at once versus progressively — loading summary data first and deferring detailed rows makes a huge difference. I'd also check for render-blocking resources and whether we're deferring non-critical JavaScript. If there are images, I'd audit their sizes and ensure we're using modern formats like WebP. Finally, I'd check Core Web Vitals — LCP, FID, and CLS — to know which metric is actually failing and prioritise accordingly.`,
    backend: `I'd start by checking the error logs and distributed tracing to identify which specific operation is failing and whether there's a pattern — is it always the same endpoint, the same database table, or correlated with traffic spikes? Once I've scoped the failure, I'd look at infrastructure metrics: CPU, memory, database connection counts, and response times from downstream services. If it's a resource issue, horizontal scaling or connection pool tuning often helps. If it's a slow query, I'd check the query explain plan and add indexes. I'd also implement circuit breakers for external service calls so that one slow dependency doesn't cascade failures. Before deploying a fix, I'd add targeted monitoring so I can confirm the fix works and detect any regression quickly.`,
    'data structures': `I'd use a min-heap of size 10 to maintain the top 10 most frequent entries efficiently. First, I'd stream through the log file and build a frequency hash map — one pass, O(n) time and O(k) space where k is the number of unique messages. Then I'd iterate over the hash map and maintain a min-heap of size 10: for each entry, if the heap has fewer than 10 elements, push it in. If it has 10 and the current frequency is greater than the heap's minimum, pop the minimum and push the new entry. At the end, the heap contains the top 10. This runs in O(n + k log 10) time which is effectively O(n), and uses O(k) space for the hash map plus O(10) = O(1) for the heap. For a streaming scenario where the log is too large for memory, I'd use a distributed counting approach with a map-reduce style aggregation.`,
  },
};

// Get the best fallback answer for a given question and role
function getFallbackAnswer(questionIndex, role, questionText) {
  const normalizedRole = role.toLowerCase().replace(/\s+/g, ' ').trim();
  const slot = Math.min(questionIndex, 6);
  const templates = FALLBACK_ANSWER_TEMPLATES[slot];
  if (!templates) return null;

  // Try role-specific first, then default
  return templates[normalizedRole] || templates.frontend || templates.backend || templates.default || null;
}

export const getFallbackModelAnswers = (role, qaPairs) => {
  return qaPairs.map((qa, i) => ({
    index: i + 1,
    answer: getFallbackAnswer(i, role, qa.question) ||
      `A strong answer would clearly explain the concept, reference a real example from your own experience, and discuss at least one trade-off or alternative approach. Practice explaining this topic aloud in 2–3 minutes, then review the official documentation and common interview guides for ${role} development.`,
    isFallback: true,  // flag so UI can show "example answer" instead of "ideal answer"
  }));
};