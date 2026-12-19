# OpsMind AI — AI Operations Command Center

**Live app:** https://kmsasikumar.github.io/infriqa-opsmind-ai/
**Repository:** https://github.com/KmSasikumar/infriqa-opsmind-ai

I built OpsMind AI for the Infriqa hackathon around one idea: an operations
team should be able to **Design** an AI agent workflow, **Build** and test it
with a live run, and **Operate** a real incident queue with it — in one place,
with every AI decision explainable.

## The problem I am solving

Support and incident teams drown in unstructured reports. A human reads every
ticket, guesses the category, severity and owning team, and the SLA clock is
already ticking. Most "AI triage" tools hide their reasoning — an operator is
told "P2, Payments" with no evidence, so nobody trusts it enough to automate.

## My solution

OpsMind AI is a production-style operations command center:

- **Command Center** — KPI cards (open incidents, critical P1s, SLA compliance,
  MTTR) over a live incident queue with search and severity/status/category
  filters, severity-sorted, SLA state on every row.
- **AI Triage** — I paste a plain-language incident report and OpsMind
  classifies **category, severity (P1–P4), owning team and response SLA**.
  Crucially, it shows its work: every matched keyword, the points it scored,
  the impact signals behind the severity, a confidence score, and the
  runner-up categories it considered. No black box.
- **Workflow Studio (Design)** — I compose the agent workflow from
  Intake → Classify → Assign → Notify → Escalate → Resolve steps: add, remove
  and reorder, with validation (Intake first, resolve once) before it can run.
- **Live run (Build → Operate)** — I execute my designed workflow against a
  real open incident and watch a step-by-step live log; the run is recorded on
  the incident's timeline and moves it into progress.
- **Incident drawer** — full detail, SLA deadline, assign-to-me, start work,
  resolve, and a complete event timeline.
- **Analytics** — incidents by severity and category, an SLA compliance donut,
  and mean time to resolve, all computed live from the queue.
- **Persistence** — everything (incidents, my workflow design, run count)
  persists in `localStorage`; first load seeds a realistic demo queue, and my
  changes survive reload. I verified this end-to-end in a headless browser:
  create an incident → reload → it is still there, correctly triaged.

## Design → Build → Operate

| Phase | In OpsMind AI |
|---|---|
| **Design** | Workflow Studio: compose and validate the agent workflow; spec-first build (`KIRO-SPEC.md`) |
| **Build** | Live run executes the design against a real incident with a step log; pure logic unit-tested |
| **Operate** | Command Center queue, SLA tracking (P1 1h · P2 4h · P3 24h · P4 72h), analytics, MTTR |

## Architecture

```mermaid
flowchart LR
    Reporter[Reporter / customer report] --> Triage[AI Triage engine<br/>logic.js — rule + keyword scoring]
    Triage -->|category · severity · team · SLA<br/>+ scoring evidence| Queue[Incident queue]
    Design[Workflow Studio<br/>Design] --> Runner[Live workflow runner<br/>Build]
    Runner -->|executes steps, writes timeline| Queue
    Queue --> Ops[Command Center + drawer<br/>Operate]
    Queue --> Analytics[Analytics<br/>SLA · MTTR · mix]
    Queue <--> Store[(localStorage<br/>seeded state)]
```

- `logic.js` — pure, dependency-free engine: triage scoring, SLA windows and
  status, filtering, stats/MTTR, workflow validation. Runs in the browser and
  in Node for tests.
- `app.js` — state, rendering, workflow builder/runner, charts, toasts.
- `index.html` / `styles.css` — semantic shell and a restrained dark ops theme
  (canvas `#0B1220`, teal `#2DD4BF` accent, severity colours with text labels,
  no gradients), responsive, `prefers-reduced-motion` aware.

## Tech stack

Vanilla HTML/CSS/JavaScript — **no build step, no dependencies**. Node's
built-in test runner for unit tests. Deployed as a static site
(GitHub Pages; also deployable to Vercel as-is — `vercel.json` included).

## Run it locally

```bash
git clone https://github.com/KmSasikumar/infriqa-opsmind-ai.git
cd infriqa-opsmind-ai
python3 -m http.server 8000   # then open http://localhost:8000
npm test                      # 10 unit tests for the triage/SLA engine
```

## Screenshots

| Command Center | AI Triage |
|---|---|
| ![Command Center](screenshots/01-command-center.png) | ![AI Triage](screenshots/03-ai-triage.png) |

| Workflow live run | Analytics |
|---|---|
| ![Workflow run](screenshots/04-workflow-run.png) | ![Analytics](screenshots/05-analytics.png) |

More in [`screenshots/`](screenshots/) (incident drawer, mobile layout).

## How I built this — AI tools disclosure

I built this with AI assistance and I am transparent about it: I wrote a
Kiro-style spec first (`KIRO-SPEC.md` — Requirements → Design → Tasks), got an
outside design critique via the Muse and applied its palette, empty-state,
accessibility and scoring-breakdown recommendations (`DESIGN-CRITIQUE.md`;
my Gemini/Qwen connectors were unavailable that day, which I noted there),
and pair-built the code with Muse/Codex assistance. The triage engine,
tests and verification (headless-browser persistence + workflow-run checks,
zero console errors) are all in this repo for anyone to audit.

— Sasi Kumar Yadav

## Tools I used — Design → Build → Operate evidence

- **Google Stitch (design):** I generated the "AI Operations Command Center"
  design system in Stitch (dark obsidian surface, ice-cyan active indicators,
  semantic severity colours, KPI cards, incident queue, triage panel,
  workflow pipeline, analytics) and used it as my visual reference:
  https://stitch.google.com/projects/10558261235413231255
- **Kiro (spec):** I ran a Kiro "Build with spec" session producing
  requirements / design / tasks for OpsMind AI (10 requirements with pass/fail
  criteria, architecture design, 20 ordered tasks):
  https://app.kiro.dev/session/9ff5443d-a5b7-43ec-b02c-d42348ff3077
  My working spec is also in `KIRO-SPEC.md`.
- **Codex / Muse (build):** I built and tested the app with AI coding
  assistance; all triage logic is unit-tested (`node --test`, 10/10).
- **Infriqa Studio (operate):** I signed in to Infriqa Studio, created the
  OpsMind AI session in my Personal workspace and generated the initial
  architecture revision there (https://infriqa.ai/studio), then shipped the
  working app at the live URL above.
