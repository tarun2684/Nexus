# ADR-002: Weekly leaderboard accounting

**Date:** 2026-12-28  
**Status:** Accepted

The leaderboard sums every `events.xp_delta` (positive and negative) in the current ISO week, using Monday 00:00 IST through the next Monday 00:00 IST. Penalties count so the ranking reflects net progress honestly. PostgreSQL event rows are authoritative; Redis sorted sets are a rebuildable cache keyed by ISO week and expire after the week boundary.

The query groups by user over the indexed event timestamp window. Validate the query plan with `EXPLAIN ANALYZE` against the provisioned PostgreSQL database before relying on production performance; SQLite development runs cannot establish PostgreSQL index usage.
