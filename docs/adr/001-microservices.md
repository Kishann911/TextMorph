# ADR 001: Transition to Service-Oriented Micro-Architecture

## Status
Accepted

## Date
2026-01-02

## Context
The initial implementation was monolithic, with logic spread across API routes and utility files. As the system added complex ML tasks (Inpainting, Blending, Google Vision), the need for better isolation, testing, and independent scaling became critical.

## Decision
We decided to refactor the core logic into dedicated Service classes (Singleton pattern) located in `lib/services/`. Each service (Storage, OCR, Job) has a single responsibility.

## Consequences
- **Pros**: Independent testability (can mock services), cleaner API routes, better isolation of ML logic.
- **Cons**: Increased boilerplate for small tasks.
- **Scaling**: We can now move these services to separate containers/lambdas in the future with minimal code changes.
