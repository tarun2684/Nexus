# Nexus Frontend Product Polish

## Purpose

This document records the current product direction for the Nexus frontend and the practical scope of the player hub. The app keeps its pixel RPG identity while using a calmer layout, clearer hierarchy, and navigation that works on desktop and mobile.

## Product principles

- Keep the next useful action obvious: start a quest, share proof, or review progress.
- Show game rewards as supporting information, with readable titles and status first.
- Use the existing dark blue world palette, warm gold highlights, blocky borders, and small RPG details. Reserve bright green for completion and connectivity.
- Make core actions work on touch screens, keyboard, and narrow viewports.
- Keep each action tied to a real backend route. Mark local-only UI state as such and do not imply unavailable services are live.

## Current shell and navigation

- Sticky Nexus HUD with player level, coins, streak, trophies, network state, and XP progress.
- Responsive navigation rail on desktop and fixed thumb-reachable tabs on mobile.
- Hash URLs for Quests, Party Feed, Leaderboard, and Stats & History, including browser back/forward.
- Screen title, short description, current date, and consistent content panels.
- Online/offline state and queued quest count remain visible across screens.

## Implemented screens

### Quests

- Player summary and daily XP, completion, and streak cards.
- Daily combo cards for Morning Warrior, Deep Work Ultra, Health Nut, and Perfect Day. Progress is derived from the player’s completed quests; rewards are informational because combo-award behavior is not exposed as a dedicated frontend API.
- Quest category filters, title search, reward and stat details, pending/completed states, and a three-item local focus pin list.
- Penalties stay in a collapsed warning section and require confirmation, with an optional reason.
- Quest completion keeps its idempotency key during ambiguous request failures. Redis leaderboard side effects have bounded waits on the API.

### Leaderboard

- Weekly reset window, top-three podium, current-player highlight, ranked list, and manual refresh.

### Party Feed

- Image resizing, caption, quest tag, upload state, paginated loading, lightbox, and owner-only delete control.
- Feed posts and uploads use the existing `/feed`, `/posts/upload-url`, `/posts`, and `/posts/{id}` endpoints.

### Stats & History

- 7, 30, and 90-day views, XP/active-day/best-day/quest KPIs, daily XP chart, and daily breakdown.
- Data comes from `/me/history?days=N`.

## Design system

- Background: deep blue layered over a subtle block-world grid.
- Surfaces: slate blue panels with quiet borders and restrained shadows.
- Accent: warm gold for navigation, focus, and rewards; green for success; red for penalties.
- Type: pixel display font for major game labels and a legible compact face for supporting text.
- Interaction: 44px minimum targets, visible active states, clear disabled/pending states, and reduced visual noise on mobile.

## Backend boundaries

Current backend-backed screens are Quests, Leaderboard, Party Feed, and Stats & History. Auth/Profile, Shop, Boss Battle, AI Sidekick, achievements management, and admin tools need their corresponding backend routes and authorization before they can be presented as working product features. The focus pin list is stored in this browser only.

## Next product increments

1. Add a profile/settings API, then build profile editing, avatar selection, and durable preferences.
2. Add achievement and combo award APIs, then make the combo strip report server-confirmed rewards and unlock celebrations.
3. Add authenticated multi-user sessions before exposing invite, admin, or private group controls.
4. Add shop and boss endpoints, then expose those experiences with server-validated balances and rewards.
5. Add accessible reduced-motion behavior and replace the remaining emoji-only category marks with a cohesive original icon set.

## Acceptance checklist

- Every primary tab opens a screen with a clear heading and useful empty/error states.
- Quest completion does not lock unrelated quest buttons.
- Existing API mutations retain their pending, success, and failure feedback.
- Feed pagination and delete are owner-aware; photo uploads remain bounded by backend validation.
- The desktop rail and mobile bottom navigation both fit without horizontal overflow.
- `npm run lint` and `npm run build` pass before a frontend handoff.
