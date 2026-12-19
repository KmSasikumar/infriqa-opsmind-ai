# OpsMind AI — Spec (Kiro-style: Requirements → Design → Tasks)

I wrote this spec before building, in the structure I use with Kiro, so the
build stayed honest to the Infriqa story: **Design → Build → Operate**.

## 1. Requirements

### Problem
Support and incident teams drown in unstructured reports. A human reads every
ticket, guesses category/severity/owner, and the SLA clock is already ticking.
Automation that hides its reasoning ("AI said P2") is not trusted by operators.

### Users
- **Operator / on-call engineer** — works the queue, needs severity + SLA at a glance.
- **Team lead** — designs the automation workflow, watches SLA/MTTR.
- **Reporter** — describes the problem in plain words, gets routed instantly.

### Functional requirements
1. **Command Center** — KPI cards (open, critical P1, SLA compliance, MTTR) and an
   incident queue with search + severity/status/category filters, severity-sorted.
2. **AI Triage** — from a free-text description, classify category, severity (P1–P4),
   owning team and response SLA, with a **transparent scoring breakdown**: every
   matched keyword, its points, impact signals, confidence, runner-up categories.
   A no-match input must degrade safely and say so.
3. **Workflow Studio (Design)** — compose an agent workflow from
   Intake/Classify/Assign/Notify/Escalate/Resolve steps; add, remove, reorder;
   validate (Intake-first, single Resolve) before a run is allowed.
4. **Live run (Build → Operate)** — execute the designed workflow against a real
   queue incident with a step-by-step live log; record the run on the incident timeline.
5. **Incident drawer** — full detail, SLA state, assign-to-me, start work, resolve,
   timeline of every event.
6. **Create incident** — form input is AI-triaged on submit; reporter never picks
   category/severity manually.
7. **Analytics** — incidents by severity and category, SLA compliance donut, MTTR.
8. **Persistence** — all state in `localStorage`; seed data on first load; a created
   incident, workflow design and run count survive reload. Reset-to-seed available.

### Non-functional requirements
- Static site, **no build step**: `index.html` + `styles.css` + `app.js` + `logic.js`.
- Pure logic isolated in `logic.js`, unit-tested with `node --test` (no dependencies).
- Accessible: labels, `:focus-visible`, `aria-live` toasts/run log, severity never
  conveyed by colour alone, `prefers-reduced-motion` respected.
- Responsive down to mobile; no secrets, no network calls, no tracking.

## 2. Design

```
┌────────────┬──────────────────────────────────────────────┐
│ Sidebar    │ Topbar (view title + New incident)           │
│ · nav      │ ┌ KPI cards ──────────────────────────────┐  │
│ · Design→  │ │ Incident queue (search/filter/table)    │  │
│   Build→   │ └─────────────────────────────────────────┘  │
│   Operate  │ Views: Command · AI Triage · Workflow ·      │
│            │        Analytics    + drawer + modal + toasts│
└────────────┴──────────────────────────────────────────────┘
```

- **Palette** (from the design critique in `DESIGN-CRITIQUE.md`): canvas `#0B1220`,
  surface `#141F30`, border `#2A3A4F`, text `#F1F5F9`, muted `#A8B7C9`,
  teal `#2DD4BF` primary, red `#F87171` P1, amber `#FBBF24` P2/at-risk,
  blue `#60A5FA` P3, green `#4ADE80` success. Depth from borders, not gradients.
- **Triage engine**: rule + keyword scoring. Category keywords score 2 pts
  (3 for multi-word phrases); impact phrases set severity; confidence derives
  from the winning margin. Every point is rendered in the UI — explainable AI.
- **SLA model**: P1 = 1h, P2 = 4h, P3 = 24h, P4 = 72h response windows;
  states: met / on-track / at-risk (<25% remaining) / breached.
- **State**: single `state` object `{ incidents, workflow, runs, seq }`,
  serialised to `localStorage` on every mutation.

## 3. Tasks

- [x] `logic.js` — triage, SLA, filtering, stats, workflow validation (pure functions)
- [x] `tests/logic.test.js` — 10 unit tests, `node --test`
- [x] `index.html` — semantic shell: sidebar, 4 views, drawer, modal, toasts
- [x] `styles.css` — dark ops theme, responsive, reduced-motion
- [x] `app.js` — state, seeding, rendering, triage UI, workflow builder + runner,
      analytics charts (inline SVG/CSS bars), drawer actions, persistence
- [x] Design critique pass (Codex) — palette, empty states, a11y, scoring breakdown
- [x] Headless-browser verification — create → reload persistence, triage verdict,
      workflow run log, zero console errors; screenshots in `screenshots/`
- [x] GitHub repo + Vercel deployment + README
