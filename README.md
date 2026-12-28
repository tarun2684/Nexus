<div align="center">

# ⚔️ Nexus

**An RPG-style life & habit tracker for you and your friends.**

Turn real-life habits — studying, shipping code, training, reading — into quests, XP, streaks, and a weekly leaderboard.

[![Status](https://img.shields.io/badge/status-pre--code%20%2F%20planning-yellow)](#project-status)
[![Stack](https://img.shields.io/badge/backend-FastAPI-009688)](#tech-stack)
[![Stack](https://img.shields.io/badge/db-PostgreSQL-336791)](#tech-stack)
[![License](https://img.shields.io/badge/license-TBD-lightgrey)](#license)

</div>

---

## Overview

**Nexus** (working title *Level Up*) is a Minecraft/pixel-themed, RPG-style life & habit tracker built as a private multi-user web app for a small friend group. You complete real-life quests, earn XP and coins, level up, keep daily streaks, compete on a weekly leaderboard, share progress photos, and get coaching from an AI "sidekick" NPC.

It's also a deliberate learning project — a vehicle for going deep on FastAPI, async Python, PostgreSQL, Redis, auth, and practical LLM integration.

## Features

- **Quest system** — Main, Side, Health, and Leisure quests, plus penalties, each with XP and coin rewards
- **XP & levels** — cumulative XP against an interpolated level curve, with rank tiers from Beginner to Master
- **Streaks & combos** — daily streaks with milestone rewards, and auto-firing combos (e.g. *Morning Warrior*, *Deep Work Ultra*) when quest sets are completed together
- **Boss battles** — a high-difficulty weekly objective for a large XP/coin/trophy payout
- **Achievements** — auto-unlocked from stats, plus a few manual claims
- **Weekly leaderboard** — live-ish ranking of the group by weekly XP
- **Social feed** — photo sharing and a chronological activity feed (level-ups, boss kills, achievements)
- **AI sidekick** — generates personalized quests, parses natural-language activity logs ("studied ML for 2 hours and went for a run"), and delivers a weekly, in-character review

## Tech Stack

| Layer | Choice |
|---|---|
| Backend | FastAPI (Python, async) |
| Database | PostgreSQL (via SQLModel + Alembic) |
| Cache / Queue | Redis (leaderboard, rate limiting, job queue) |
| Background jobs | ARQ / Celery worker (rollovers, weekly resets, reminders) |
| Object storage | Cloudflare R2 (photos, signed URLs) |
| AI | LLM API (quest generation, NL logging, weekly reviews) |
| Frontend | React (installable PWA) |

```
[ React PWA ]  ──HTTPS/JSON──▶  [ FastAPI ]  ──▶  [ PostgreSQL ]
   (browser)                        │      ├──▶  [ Redis: cache + queue + rate limit ]
   Realtime/WS ◀────────────────────┘      ├──▶  [ Object Storage: photos ]
                                            └──▶  [ LLM API: AI sidekick ]
                        [ ARQ/Celery worker ] ──▶ scheduled rollovers, weekly reset, reminders
```

**Design principles:** server-authoritative XP (clients never send XP amounts), append-only event log as the source of truth for every state change, invite-only access, and a cost target of $0–$10/month on free-tier hosting.

## Project Status

Sprints 6–7 now have local implementation for the weekly leaderboard (IST SQL window, Redis cache, write throttling, and UI) and the private photo feed (R2 presigned uploads/reads, client resize and thumbnails, post metadata, pagination, and owner deletion). Live R2 setup and upload verification still need account credentials. Multi-user ranking and the full two-account anti-cheat check depend on Sprint 5 authentication; PostgreSQL query-plan verification needs a live Postgres instance. See [nexus-action-plan.md](nexus-action-plan.md) for completed and outstanding items.

## Documentation

| Doc | Description |
|---|---|
| [level-up-requirements.md](level-up-requirements.md) | Full requirements: goals, personas, functional & non-functional requirements, architecture |
| [nexus-action-plan.md](nexus-action-plan.md) | Master action plan / checklist across all sprints |
| [nexus-sprint-0-tasks.md](nexus-sprint-0-tasks.md) | Sprint 0 — groundwork: repo, tooling, local infra, ADR |
| [nexus-sprint-1-tasks.md](nexus-sprint-1-tasks.md) | Sprint 1 — data foundation: models, migrations, seed data |
| [nexus-sprint-2-tasks.md](nexus-sprint-2-tasks.md) | Sprint 2 ⭐ (M1) — the game engine: level curve, streaks, combos, achievements |

## Getting Started

Configure `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, and `R2_ENDPOINT_URL` for photo uploads. The bucket also needs CORS rules that let the app origin upload JPEG/PNG/WebP objects. Then start local services:

```bash
docker compose up -d              # Postgres + Redis
uv sync                           # install deps
uv run alembic upgrade head       # create the schema
uv run python scripts/seed.py     # seed the quest catalog
uv run uvicorn app.main:app --reload
curl localhost:8000/health        # {"status":"ok","db":"ok","redis":"ok"}
curl localhost:8000/quests        # full catalog, grouped by category
```

See [nexus-sprint-0-tasks.md](nexus-sprint-0-tasks.md) (groundwork) and [nexus-sprint-1-tasks.md](nexus-sprint-1-tasks.md) (data foundation) for how each piece got built.

## License

TBD.
