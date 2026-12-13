---
name: document-work
description: >-
  Use this skill after completing a significant task or development milestone
  to prepare a concise, accurate entry for docs/ai-development-log.md and
  present it for user review. Do not use for trivial changes, formatting, or
  minor fixes.
---

# Document Work

Prepare a concise, factual development log entry for `docs/ai-development-log.md` after a significant task or milestone.

## Procedure

1. **Assess significance and avoid duplication**
   - Confirm the work represents a significant task or milestone (skip trivial edits, formatting, or minor fixes).
   - Read `docs/ai-development-log.md` to check existing entries and avoid duplicating already documented work.
   - If `docs/design-decisions.md` already captures detailed architecture, summarize decisions concisely in the log and reference `docs/design-decisions.md` rather than duplicating it.

2. **Gather verifiable context**
   - Inspect recent changes (for example, `git status` and `git diff` if available, or modified files).
   - Review the current conversation context and any verification outputs (tests, type checks, format checks, code reviews) actually observed.
   - Check the model name: include it only if reliably known from the current session; otherwise write `Unknown`.

3. **Draft the entry**
   - Follow the template in `docs/ai-development-log.md` and include:
     - **Task & Objective:** What was requested and why.
     - **Model:** Exact known model name, or `Unknown`.
     - **Proposed Approach:** The agent's proposed approach and any alternatives considered.
     - **Decisions & Ownership:** Key architectural or design decisions, explicitly distinguishing **Agent-proposed** vs. **User-approved / User-made**.
     - **Issues & Incorrect Suggestions:** Mistakes, incorrect assumptions, unnecessary abstractions, or over-engineering identified, and how they were resolved.
     - **Corrections & Human Interventions:** Manual edits, pushback, or direction explicitly provided by the user.
     - **Verification:** Tests, type checks, format checks, and code reviews actually run and their observed results (or `Not run` / `N/A` if none).
   - Never fabricate user contributions, decisions, verification results, or model names. Mark unavailable details as `Unknown`.

4. **Present for user review**
   - Show the drafted entry to the user and ask for confirmation or edits—especially for subjective decisions, personal contributions, and model/context gaps—before treating the entry as final.
   - Only write or finalize the entry in `docs/ai-development-log.md` once the user reviews and approves it (or asks you to apply it directly).
