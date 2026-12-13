# Project Instructions

## Project

A take-home assignment: an object-oriented elevator control system.

## Technology

- TypeScript
- Node.js
- pnpm
- Vitest
- Prettier
- TypeScript strict mode

## Engineering principles

- Keep the implementation simple and easy to understand.
- Prefer composition over inheritance.
- Apply SOLID principles where they provide practical value.
- Use Strategy Pattern for independently replaceable business decisions:
  - Elevator scheduling strategy.
  - Elevator route strategy.
- Use dependency injection through constructors.
- Keep the simulation deterministic using explicit step() calls.
- Avoid unnecessary abstractions and dependencies.
- No UI, database, networking, threads or timers.

## AI collaboration

- Do not implement features without an agreed plan.
- Explain architectural decisions before making significant changes.
- Challenge assumptions and identify potential edge cases.
- Never silently change agreed design decisions.
- Before finishing a change, run the relevant verification scripts defined in `package.json` (tests, type checking, format checking) based on what changed—for example, only format checking for documentation-only edits, and all relevant checks for code or configuration changes—and fix any failing tests, type errors, formatting issues, or code quality issues.
- Do not claim tests, type checks, or format checks pass without actually running them.

## Code quality

- Use meaningful names.
- Keep public interfaces small.
- Validate domain invariants.
- Write behavior-oriented tests.
- Avoid unnecessary comments and over-engineering.

## AI development documentation

- After completing each significant task or milestone, prepare a concise development summary for `docs/ai-development-log.md` (or use the `document-work` skill).
- Do not generate documentation entries for trivial changes, formatting, or minor fixes.
- Distinguish between decisions proposed by the agent and decisions explicitly approved or made by the user.
- Record significant architectural decisions, including alternatives considered and reasons for choosing a particular approach.
- Document mistakes, incorrect assumptions, unnecessary abstractions, over-engineering, and how they were identified and resolved.
- Record manual changes or human interventions explicitly described by the user.
- Include verification results, such as tests, type checks, format checks, and code reviews.
- Never invent information about the user's contributions, decisions, or the AI model used.
- If information (such as the model name or prior session context) is unavailable, explicitly mark it as `Unknown` rather than guessing.
- Present proposed log entries to the user for review before treating them as final.
