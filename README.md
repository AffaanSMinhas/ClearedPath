# ClearedPath

An AI-assisted CV tool for UK job seekers. You upload a CV and paste a job
description, and ClearedPath:

- scores how well the CV matches the job,
- lists the missing keywords and requirements,
- suggests improvements grounded in experience you actually have,
- rewrites bullet points and produces a tailored CV and cover letter.

> **Status: the backend is currently suspended.**
> The live site (clearedpath.co.uk) may be offline. If the pages do load, anything
> that needs the backend will not work: signing up or logging in, saving your profile
> or CVs, and the AI features. No user information can be saved while the backend is
> suspended. The code in this repository is complete enough to read and review.

## How it works

```
Browser (static HTML/CSS/JS, hosted on Vercel)
   │   Supabase JS client: sign-in, profile and CV storage (Row Level Security)
   ▼
Supabase Edge Functions (Deno / TypeScript)
   │   authenticate the user → check plan → per-user rate limit → AI pipeline
   ▼
LLM provider (Groq by default, or Anthropic), chosen by environment variables
```

- **Frontend** (`clearpath/`): plain HTML, CSS and JavaScript with no framework.
  `assets/api.js` is the single place that calls the backend. `assets/auth.js` wraps
  Supabase Auth.
- **Backend** (`supabase/functions/`): Supabase Edge Functions written in TypeScript.
  API keys are read from environment variables on the server and never reach the
  browser.

## The AI pipeline (`supabase/functions/ai-next`)

The design principle is that **the language model writes text, and deterministic
code makes the decisions**. That makes scores repeatable and stops the model
inventing experience the candidate does not have.

| stage | file | what the LLM does | what plain code does |
|---|---|---|---|
| 1. Match | `_shared/extract.ts`, `match.ts`, `scoring.ts` | extracts structured fields from the job description and the CV (required and nice-to-have skills, years, education, sections) | computes the score: required and nice-to-have coverage, quantified bullets, section completeness and keyword distribution. `scoring.ts` contains no LLM calls. |
| 2. Suggestions | `_shared/suggest.ts`, `evidence.ts` | proposes "you may have…" suggestions for each gap, each tied to a real item from the user's saved experience | loads that experience from the database and rates each suggestion low, medium or high risk by how well it overlaps the requirement |
| 3. Bullets | `_shared/bullets.ts` | writes bullet-point options for a confirmed suggestion | splits the facts, checks the output against them and drops bullets that fail |
| 4. Assemble | `_shared/assemble.ts` | applies the confirmed improvements to the original CV text | — |

Around the pipeline, `ai-next/index.ts` handles authentication, free and pro plans,
per-user rate limits, input length limits and CORS. `_shared/llm.ts` puts the model
behind one function, so switching provider or model is a configuration change.

**What is not in this repository:** the database schema, the payments and contact
functions, and the earlier production version of the AI function, which
`assets/api.js` still calls at `/ai/...`. `ai-next` is its rebuild.

## Running the frontend locally

The pages are static, so any local web server works:

```bash
python -m http.server 8765 --directory clearpath
# then open http://localhost:8765
```

With the backend suspended, only the static pages (home, pricing, blog, about,
legal) will work.

## Team

ClearedPath was built by a team of three: yahayej, affaanminhas and Hussam.

**My role (Hussam):** I built the `ai-next` pipeline in `supabase/functions/`
(match, suggestions, bullets, assemble), connected the ATS page to it, and worked on
front-end fixes across the site.
