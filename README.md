# Beyond Syllabus

[![CI](https://github.com/DevRedz/BeyondSyllabus/actions/workflows/ci.yml/badge.svg)](https://github.com/DevRedz/BeyondSyllabus/actions/workflows/ci.yml)

**Turns Columbia coursework into resume skills and project bullets, built around what the student actually did.**

[Live demo](https://humor-project-w1.vercel.app) · [Setup guide](docs/SETUP.md)

A resume line like "Introduction to Databases" says little about what a student can do. Asking an AI to improve it creates a new problem: a syllabus shows what was *taught*, and the AI may write as if the student *did* all of it.

Beyond Syllabus separates the two. It reads the assignment, lists what it asked for, and has the student tick the parts they completed. Project bullets are drafted from those answers.

<img src="docs/images/confirm-your-work.png" alt="A checklist of four homework requirements. Two are ticked as completed by the student." width="420">

*The confirmation step, shown with sample data.*

## What it does

- **Finds the course.** Searches a catalog scraped from the Columbia Bulletin, down to the term, section and instructor.
- **Drafts skills and bullets.** Works from the catalog description or an uploaded syllabus, plus an optional assignment and target role.
- **Imports course history.** Reads a transcript PDF or screenshots and matches the rows to the catalog.
- **Collects peer votes.** Students can share items. Only people who marked the course as completed can vote.
- **Builds a resume.** Drag saved items into place, edit the wording, then copy, download or print.

## Tech stack

Next.js 16 (App Router), React 19, TypeScript, Supabase (Postgres, Auth, Storage), OpenAI Responses API, Vitest, GitHub Actions, Vercel.

## Architecture

```mermaid
flowchart LR
  student([Student's browser])
  bulletin[Columbia Bulletin]
  scraper[Scraper script]
  openai[OpenAI Responses API]

  subgraph vercel[Next.js on Vercel]
    api[Pages and API routes<br/>check user, validate input]
    log[LLM call logger]
  end

  subgraph supabase[Supabase]
    auth[Google sign-in]
    db[(Postgres)]
    files[(Private syllabus files)]
  end

  chain[Prompt Chain Tool<br/>separate staff app]

  student --> api
  student -->|signs in| auth
  api -->|checks session| auth
  api -->|filters by user_id| db
  api --> files
  api --> log
  log -->|prompt| openai
  log -->|prompt, tokens, time, errors| db
  bulletin --> scraper -->|courses, terms, sections| db
  db -->|logged calls| chain
```

**From an assignment to a saved bullet**

1. The student picks a course and uploads an assignment. The API route checks the session, file type and size, then extracts the text.
2. The model returns a list of requirements. Nothing is written as the student's work yet.
3. The student ticks what they completed and adds the tools they used.
4. A second model call drafts skills and bullets from those answers. The server checks the format and limits.
5. The student edits and picks what to keep. Only those items are saved to `ai_generations`.

## How it works

**Keeping the AI honest.** The model must answer in a fixed JSON schema, and the server checks the shape and limits again before using it. If the student says they didn't complete the assignment, the server drops every project bullet, whatever the model wrote. When a student edits a draft, the original AI wording is kept beside it.

**Access control.** API routes check the signed-in user, then query with a server-only key that bypasses row level security. That makes the `user_id` filter in each query the real guard, so tests check that one student can't change another's data.

**Scraper.** `scripts/scrape-columbia-bulletin.js` collects departments, courses, terms, sections and professors. It previews by default and writes only with `--write`. Re-runs look up existing courses, catalog versions and professors before adding new ones.

**Watching the AI.** Every OpenAI request is logged with its model, prompt, tokens, time and errors. Text from transcripts and assignment files is replaced before logging, and a failed log write never breaks the student's request. A companion [Prompt Chain Tool](https://github.com/DevRedz/BeyondSyllabus_PromptChainTool) replays logged calls on other models, except where private text was left out, and compares the results.

## Decisions

### 1. Ask students to confirm their work before writing about it

A syllabus says what was taught, not what a student did. Early on I worried that generating bullets straight from it would invent work. So the app turns an assignment into a checklist, and drafts bullets from what the student confirms. The first version was one long form. I replaced it with a four-step wizard, because it asked for too much at once.

**The cost:** more steps before the first result. It also relies on honest answers, and how often a draft still overstates the work hasn't been measured.

### 2. Keep a course's status separate from the terms it was taken

`user_courses` holds one row per student and course, with a status such as completed. `user_course_history` holds each term and section. They looked redundant, and I considered merging them. I kept both because a student can take a course in more than one term, while voting needs one clear answer to "did this person complete it?"

**The cost:** an import writes to two tables, and they can drift apart. That happened once: a missing unique constraint made the second write fail after the first had succeeded. Adding the constraint fixed the cause, but the two writes still aren't in one transaction.

### 3. Let students import courses without showing their grades

Typing in every past course is tedious, so the app reads a transcript. But a transcript also shows grades. Students can upload screenshots of their course list instead, with grades cropped out. Either way, they review the matched courses before anything is saved.

**The cost:** reading screenshots depends on the model, so rows can be misread or missed. That is why the review step is required.

## Tests

```bash
npm install
npm test
```

47 tests cover scraper parsing, access between students, duplicate saves and failed AI calls. They run the real API routes against an in-memory stand-in for Supabase, so they need no keys. GitHub Actions runs lint, type check, tests and a build on every pull request.

## Known limits

- The base database schema and the `get_or_create_offering()` function aren't in this repository yet, so a new Supabase project can't be created from it alone.
- Database policies aren't tested, because the tests don't use Postgres.
- How often a draft still overstates a student's work hasn't been measured.
- Scanned PDFs aren't supported for syllabi or assignments.

## My role and use of AI

This is a solo project that I started in a class where each student builds their own product. I chose the problem, planned the features and user flow, tested the app, and decided what to keep, change or reject. A teaching assistant reviewed my progress each week, and I revised the app based on that feedback. AI coding tools wrote the code for the main features, including the scraper, sign-in and voting.

I started with Codex and Gemini, then moved to Claude Code. The earlier tools often lost track of the project's context and produced awkward screens, so many features took several rounds of correction. Two examples:

- The project details came back as one long form. I had it rebuilt as the step-by-step wizard shown above.
- The course skills page came back with two overlapping filters. I had them replaced with one switch between completed courses and all courses.

Automated tests and CI came late. I hadn't planned for them while building features, and added them after a review of the finished app. They soon found a real bug: the syllabus analysis crashed when OpenAI didn't respond. Next time I would set them up at the start.
