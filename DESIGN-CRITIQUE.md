# Design critique — OpsMind AI

I asked for an outside design critique before finalising the UI.
Transparency note: the Gemini connector returned HTTP 402 (payment required)
and the Qwen connector HTTP 403 on 19 Dec 2026, so I ran the same critique
prompt through the **Muse** instead. Its output, verbatim:

> ## OpsMind AI: 6 design improvements
>
> 1. **Clarify the command hierarchy.** Give the incident queue the largest area and strongest heading. Keep KPI cards compact above it, and reserve the detail drawer for the selected incident. Use one primary action per view.
>
> 2. **Use a restrained dark palette.** Set the canvas to `#0B1220`, surfaces to `#141F30`, borders to `#2A3A4F`, primary text to `#F1F5F9`, and secondary text to `#A8B7C9`. Use teal `#2DD4BF` for primary actions, red `#F87171` for critical severity, amber `#FBBF24` for warnings, and green `#4ADE80` for success. Avoid gradients; use borders and spacing to establish depth.
>
> 3. **Make empty states actionable.** For an empty queue, explain whether there are no incidents or filters hid them; offer **Clear filters** when relevant. In an empty workflow, show **Add first step**. For analytics without data, explain what activity will populate the charts.
>
> 4. **Make controls and status accessible.** Use semantic buttons, labels for search and filters, visible `:focus-visible` outlines, and text or icons alongside severity colors. Trap focus in the detail drawer, return focus to its trigger on close, and announce toasts and run-log updates through appropriate `aria-live` regions.
>
> 5. **Make AI scoring easy to inspect.** Show each matched keyword, its score contribution, and the resulting severity in a compact breakdown. Include a clear **No keywords matched** state and let operators override the suggested severity with a visible reason field.
>
> 6. **Add feedback to key interactions.** Give buttons and cards subtle hover, focus, and pressed states; briefly highlight a newly added workflow step. Provide move-up and move-down buttons alongside drag reordering, show a running indicator in the live log, and respect `prefers-reduced-motion` for transitions.

## What I applied

1. **Palette** — adopted exactly (`#0B1220` canvas, `#141F30` surfaces, `#2A3A4F`
   borders, teal `#2DD4BF` primary, red/amber/green severity semantics).
   No gradients anywhere; depth comes from borders and spacing.
2. **Actionable empty states** — the queue distinguishes "filters are hiding
   everything" (with a **Clear filters** button) from "no incidents yet";
   an empty workflow prompts to add Intake; analytics explains what populates it.
3. **Inspectable AI scoring** — the triage verdict renders a scoring table:
   each matched keyword with its point contribution, impact signals per severity
   level, runner-up categories, and an explicit "No keywords matched" state.
4. **Accessibility + micro-interactions** — labelled controls, `:focus-visible`
   outlines, `aria-live` toasts and run log, drawer returns focus to its trigger,
   severity badges carry text (P1–P4) not colour alone, move ↑/↓ buttons,
   a flash highlight on newly added workflow steps, a running spinner in the
   live log, and `prefers-reduced-motion` support.
