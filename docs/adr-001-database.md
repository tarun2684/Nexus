# ADR-001: Database, Auth & Storage

**Date:** 2026-08-13  
**Decision:** Neon (managed Postgres) + Cloudflare R2 (object storage). Nexus uses invite-only custom HS256 bearer tokens and PBKDF2 password hashes for local account auth.

**Why:** This is a deliberate learning project. Neon provides managed Postgres, and R2 provides S3-compatible object storage with no egress fees. Account auth is implemented in the app so the user can audit and control it. The initial draft proposed `fastapi-users`; the implementation chose a small custom auth layer to avoid adding an unneeded framework integration before deployment.

**Consequence:** Sprint 5 implements one-time admin bootstrap, invite-only registration, login, signed tokens, password hashing, and per-user data isolation. Sprint 7 uploads directly to R2 through presigned S3-compatible URLs. Locally, Postgres and Redis run via Docker Compose; Neon/Upstash are provisioned when deploying.

**Revisit if:** custom auth becomes a maintenance burden, or R2/Neon free tiers stop being enough.
