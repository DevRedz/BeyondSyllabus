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

<!--
TODO(jade): ARCHITECTURE. Draw this yourself, then remove the comment marks.
Trace one request from sign-in to a saved bullet: browser, API route, OpenAI, Postgres.

## Architecture

![Architecture](docs/images/architecture.png)
-->

## How it works

**Keeping the AI honest.** The model must answer in a fixed JSON schema, and the server checks the shape and limits again before using it. If the student says they didn't complete the assignment, the server drops every project bullet, whatever the model wrote. When a student edits a draft, the original AI wording is kept beside it.

**Access control.** API routes check the signed-in user, then query with a server-only key that bypasses row level security. That makes the `user_id` filter in each query the real guard, so tests check that one student can't change another's data.

**Scraper.** `scripts/scrape-columbia-bulletin.js` collects departments, courses, terms, sections and professors. It previews by default and writes only with `--write`. Re-runs look up existing courses, catalog versions and professors before adding new ones.

**Watching the AI.** Every OpenAI request is logged with its model, prompt, tokens, time and errors. Text from transcripts and assignment files is replaced before logging, and a failed log write never breaks the student's request. A companion [Prompt Chain Tool](https://github.com/DevRedz/BeyondSyllabus_PromptChainTool) replays logged calls on other models, except where private text was left out, and compares the results.

<!--
TODO(jade): DECISIONS. Write three in your own words, then remove the comment marks.
For each: what you chose, what else you considered, and what it cost you.
Ideas: courses and course_offerings as separate tables; asking students to confirm their work;
checking access in API code instead of relying on row level security.

## Decisions

### 1. …
### 2. …
### 3. …
-->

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

## Use of AI in development

This project was built with help from Claude Code. Commits that credit Claude as author or co-author include the LLM call log, resume editing and export, the Next.js 16 upgrade, and the test suite.

<!--
TODO(jade): YOUR CONTRIBUTION. Only you know this part. Replace this comment with 2 to 4 sentences:
- which parts you designed or wrote yourself
- how you used AI before December 2026, where commits don't say
- one time you rejected or corrected what the AI produced
-->
