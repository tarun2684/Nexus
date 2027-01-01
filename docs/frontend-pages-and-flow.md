# Nexus — Frontend Pages, Visuals & User Flow Blueprint

**Companions:** [level-up-requirements.md](../level-up-requirements.md) · [nexus-action-plan.md](../nexus-action-plan.md) · [onboarding.md](onboarding.md)  
**Purpose:** Complete specification of every frontend page, what belongs on each screen, how users move through the app, and the RPG visual polish (including low-poly / pixel-anime quest icons) that ties it all together.

---

## 1. Current State Snapshot

What already exists in `frontend/src/`:
- [AppContent.tsx](../frontend/src/AppContent.tsx) stacks `CharacterPanel`, `QuestBoard`, `Photo feed`, and `Weekly leaderboard` onto **one scrolling page**. It already declares `type Screen = 'quests' | 'leaderboard' | 'feed'` and `screen`/`setScreen`, but navigation and conditional rendering aren't wired up yet.
- [api.ts](../frontend/src/api.ts) wraps `fetchQuests`, `fetchUserState`, `completeQuest`, `fetchHistory`, `fetchLeaderboard`, `fetchFeed`, and `uploadPost`.
- [offlineQueue.ts](../frontend/src/offlineQueue.ts) already handles IndexedDB queueing and automatic flush on reconnect.

Existing backend routers in `app/routers/`:
- **Live now:** `GET /quests`, `GET /me/state`, `POST /quests/{id}/complete`, `POST /penalties/{id}`, `GET /me/history`, `GET /leaderboard/week`, `POST /posts/upload-url`, `POST /posts`, `GET /feed`, `DELETE /posts/{id}`
- **Planned (not yet on backend):** Auth & Invites (Sprint 5), Shop / Combos / Achievements APIs, Boss Battle, AI Sidekick (Sprints 9–10), Admin

---

## 2. Shared App Shell

Every authenticated route renders inside one persistent shell:

- **Top HUD bar** ([HUD.tsx](../frontend/src/components/HUD.tsx)):
  - Nexus wordmark / mini emblem
  - Level + accurate XP progress bar (to next level)
  - Stat pills: Coins, Streak (with evolving flame tier), Trophies
  - Network status pill (`Online` / `Offline · N queued`)
  - Optional sound toggle (retro SFX on/off, muted by default)
- **Navigation bar:**
  - **Mobile:** Fixed bottom tab bar (thumb-reachable, ≥44px tap targets, `env(safe-area-inset-bottom)`) with primary tabs: `Quests`, `Feed`, `Leaderboard`, `History`, `More` (opens `Sidekick`, `Shop`, `Profile`, and `Admin` if admin).
  - **Desktop:** Left sidebar or compact top tab strip showing all tabs.
- **Global overlays:**
  - **Toast** ([Toast.tsx](../frontend/src/components/Toast.tsx)) for quick success/error feedback
  - **Floating `+XP` / `+coins` popup** on quest completion
  - **Celebration Modal** when `leveled_up` is true, a combo fires, or an achievement unlocks
- **Routing:** Use `react-router-dom` (or hash routing) for clean URLs, browser back-button support, deep-linked invite URLs (`/signup?code=...`), and automatic `401` → `/login` redirects.

---

## 3. Page-by-Page Specification

### Phase 1 — Build Now (backend already exists)

#### 1. Quests / Home (`/`)
The main daily hub where players spend most of their time.

- **Character Summary Strip** (`CharacterPanel`):
  - Stylized pixel / low-poly avatar with **rank-tier frame** (`Novice` → `Legend`)
  - Display name, rank title, today's XP, quests completed today, streak + active Code Shield indicator
- **Daily Combos Strip** (from [combos.yaml](../app/data/combos.yaml)):
  - Visual cards for *Morning Warrior*, *Deep Work Ultra*, *Health Nut*, and *Perfect Day*
  - Show mini progress dots/icons (e.g., `1/2` done) and pulse-glow any missing quest on the board when you're **1 quest away** from firing a combo
- **Pinned Today (Optional Focus Strip):**
  - Let the player pin up to **3 priority quests** at the top so mobile users don't have to scroll through all 22 quests
- **Quest Board (Tabbed/Filtered by Real Categories):**
  - Categories matching [quests.yaml](../app/data/quests.yaml): `All` · `Main` · `Side` · `Health` · `Leisure`
  - Each quest card shows:
    - **Custom low-poly / pixel-anime icon** (see §5 below)
    - **Rarity border glow** based on XP tier (Common / Rare / Epic)
    - Title, `+XP`, `+coins`, `stat_key` pill (e.g., `prs_merged`)
    - Optional quick-note toggle (`notes` field is already supported by `CompleteQuestIn` in [completion.py](../app/routers/completion.py))
    - **Complete Quest** button (turns into completed badge + **"📸 Post proof"** quick link to `/feed?quest=...`)
- **Penalties Section (Separate & Collapsed by Default):**
  - Clearly distinct warning/cracked-heart styling for `skipped_workout`, `doomscroll`, `missed_deadline`, `junk_food_binge`
  - Requires a confirmation tap + optional reason input
  - Calls `POST /penalties/{quest_id}` (never breaks streak; XP floors at 0)
  - Right below logging a penalty, show a subtle **"Bounce back"** suggestion (e.g., *Log a 10m meditate or 30m side project to recover*)
- **Offline Behavior:**
  - Queued quests show a `Pending sync` amber pill and sync automatically via [offlineQueue.ts](../frontend/src/offlineQueue.ts) when back online.
- **Flow:**
  1. Tap **Complete Quest** → optimistic UI marks card done & plays floating `+XP`
  2. Sends `POST /quests/{id}/complete` with `client_request_id` (UUID for idempotency)
  3. On success: update `userState` cache, invalidate `['leaderboard']`, show Toast (plus Celebration Modal if leveled up / combo / achievement unlocked)
  4. On error: rollback optimistic state + show actionable error toast

---

#### 2. Weekly Leaderboard (`/leaderboard`)
Live-ish friendly competition across the group (IST week window).

- **Contents:**
  - Current week label (`week_key`) and live **reset countdown** (Monday 00:00 IST)
  - Clear accounting tooltip: net weekly XP including penalties (per [adr-002-leaderboard-window.md](adr-002-leaderboard-window.md))
  - **Top 3 Podium** card with gold/silver/bronze low-poly crown/medal icons
  - **Ranked list** (`GET /leaderboard/week`): rank, avatar sprite, display name, weekly XP, level, streak flame
  - **Highlight current user's row** (`entry.user_id === userState.user_id`)
  - Empty state & retry button on error
- **Flow:** Load from cached query → auto-refreshes when user completes a quest or taps Refresh.

---

#### 3. Photo & Activity Feed (`/feed`)
Private group proof photos and wins.

- **Contents:**
  - **Composer Card:**
    - Image picker (`JPEG / PNG / WebP`, max 5 MB) with instant preview
    - Caption input (max 1000 chars)
    - **Quest Tag Selector** (`quest_id` — already supported by `CreatePostIn` in [posts.py](../app/routers/posts.py)); auto-preselected when arriving via `/feed?quest=workout`
    - Client-side resize (1600px main + 400px thumb) and upload progress bar
  - **Feed Grid / Timeline:**
    - Author avatar + display name + relative timestamp
    - Lazy-loaded thumbnail; tap to open full `photo_url` in a lightbox modal
    - Caption + tagged quest chip (with its matching quest icon!)
    - **Delete button** (only visible if `post.user_id === userState.user_id`), confirms then calls `DELETE /posts/{id}`
  - **Cursor Pagination:** `Load more` button passing `next_cursor` to `GET /feed?cursor=`
  - *(Future enhancement)*: Interleave notable activity event cards (level-ups, boss kills, combo streaks, achievements) + emoji reactions
- **Flow:** Pick image → resize locally → request 2 presigned URLs (`POST /posts/upload-url`) → `PUT` directly to R2 → save metadata (`POST /posts`) → refresh feed.

---

#### 4. History & Stats (`/history`)
Personal analytics powered by `GET /me/history?days=N` (already wrapped as `fetchHistory` in [api.ts](../frontend/src/api.ts)).

- **Contents:**
  - Period switcher: **7 / 30 / 90 days**
  - Summary KPI cards: Total XP in period, Active days, Best day XP, Current vs Longest Streak
  - **Daily XP bar chart** (styled with crisp pixel blocks)
  - **Streak Heatmap** (GitHub-style contribution grid using IST dates, colored by daily XP intensity)
  - **Daily Log Breakdown:** date, XP earned, quests completed, combos fired, achievements unlocked
- **Flow:** Toggle `7d / 30d / 90d` → refetches `/me/history?days=N` → updates chart, heatmap, and log list.

---

### Phase 2 — Auth & Multi-User (Sprint 5; needs backend `fastapi-users` + `invites`)

#### 5. Login & Invite Sign-Up (`/login`, `/signup`)
Invite-only entry gate — unauthenticated users are redirected here.

- **Login (`/login`):**
  - Low-poly Nexus emblem + pixel hero banner
  - Email + password (or magic link / Google, matching backend choice)
  - Error banner + link to "Have an invite code?"
- **Invite Sign-Up (`/signup`):**
  - Invite code field (auto-filled from `?code=XYZ` query param)
  - Display name, email, password
  - Starter avatar picker (`steve` / `creeper` or custom pixel/anime starter characters)
  - Blocks registration without a valid invite code
- **Flow:** Axios interceptor attaches `Authorization: Bearer <token>` to all requests; any `401` clears session and bounces to `/login`. Valid login/signup stores token and redirects to `/`.

---

#### 6. Profile & Settings (`/profile`)
Player identity, unlocked badges, and PWA utilities.

- **Contents:**
  - Display name editor + **Avatar & Frame Picker** (owned avatars & cosmetic frames from the shop + rank aura)
  - Lifetime stat cards: Level & Rank Title, Total XP, Coins, Trophies, Current Streak, Longest Streak, Global Rank
  - **Achievements Gallery** (from [achievements.yaml](../app/data/achievements.yaml)):
    - Unlocked badges displayed in full color with unlock date
    - Locked badges shown as silhouettes with progress bars (e.g., `PR Veteran: 4/10`)
  - **Offline Sync Inspector:** list of queued quest completions + manual `Sync now` button
  - **PWA Install & Onboarding:** `Install app` button (if browser supports `beforeinstallprompt`) + quick tips from [onboarding.md](onboarding.md)
  - **Sign out** button

---

### Phase 3 — Economy & Boss Battles (needs backend routes; YAML catalogs exist)

#### 7. Coin Shop (`/shop`)
Spend coins from [shop.yaml](../app/data/shop.yaml).

- **Contents:**
  - Current coin balance banner
  - Item cards with custom low-poly / pixel icons:
    - **Code Shield** (100 coins, `1/week`) — shows active/ready/cooldown badge
    - **Creeper Avatar** (50 coins, `once`) — shows `Owned` / `Equip` once unlocked
    - **Gold Trophy Frame** (80 coins, `once`) — live preview around your trophy chip
  - Confirm-purchase modal; button disabled when insufficient coins or on cooldown
- **Flow:** `Buy` → `POST /shop/{item_id}/buy` (server enforces price & limits) → refresh `userState`.

#### 8. Boss Battle (`/boss` or featured card on `/`)
Weekly high-difficulty challenge (from [README.md](../README.md) & [level-up-requirements.md](../level-up-requirements.md)).

- **Contents:**
  - Low-poly boss illustration + animated HP bar
  - Weekly objective checklist + IST deadline countdown
  - Reward preview (bonus XP, coins, trophy)
  - Complete / Claim reward button

---

### Phase 4 — AI Sidekick (Sprints 9–10; needs backend `app/services/ai/`)

#### 9. AI Sidekick (`/sidekick`)
Three distinct cards, styled like an **anime / pixel NPC companion** (with a small talking portrait sprite!).

- **Natural-Language Logger (`POST /ai/log`):**
  - Input box: *"Studied ML for 2 hours and went for a run"*
  - Returns **proposed** matched quests with confidence badge & evidence snippet — **never auto-awards**
  - Renders checkboxes → player clicks **Confirm selected** → runs normal `POST /quests/{id}/complete` calls
- **Roll a Quest (`POST /ai/quest`):**
  - Generates a personalized side quest card `{title, category, difficulty, rationale}` (server assigns XP)
  - Actions: **Accept** / **Reroll**
- **Weekly NPC Review (`GET /ai/weekly-review`):**
  - Cached in-character message (refreshes Sunday 8pm IST) + **one** concrete coaching suggestion
- **Graceful Degradation:**
  - If rate-limited or monthly budget hits `$0`, show *"The sidekick is resting"* while the rest of Nexus keeps working normally.

---

### Phase 5 — Admin (`role === 'admin'` only)

#### 10. Admin Panel (`/admin`)
- **Invites manager:** create invite codes (`POST /invites`), set expiry, view used/unused status
- **Quest catalog editor:** add/edit/toggle `active`, adjust XP/coins and `stat_key`
- **Group overview:** member list, grant manual achievements (e.g., `iron_will`), and audited XP/coin corrections (writes an event, never directly edits `profiles`)

---

## 4. End-to-End User Flow

```mermaid
flowchart TD
    Start["Open Nexus PWA"] --> Auth{"Authenticated?"}
    Auth -- "No" --> Login["/login"]
    Login -- "Invite code" --> Signup["/signup?code=..."]
    Signup --> Quests
    Login -- "Valid JWT" --> Quests

    Auth -- "Yes" --> Shell["App Shell: HUD + Nav + Toast/Modal"]
    Shell --> Quests["/ Quests & Penalties"]
    Shell --> Feed["/feed Photos + Activity"]
    Shell --> LB["/leaderboard Weekly IST"]
    Shell --> History["/history 7/30/90d Stats"]
    Shell --> Sidekick["/sidekick AI NPC"]
    Shell --> Shop["/shop Coin Shop"]
    Shell --> Profile["/profile Avatar & Badges"]
    Shell --> Admin["/admin (Admin only)"]

    Quests -- "Online" --> CompleteAPI["POST /quests/:id/complete"]
    Quests -- "Offline" --> Queue["IndexedDB Queue"]
    Queue -- "Reconnect" --> CompleteAPI
    CompleteAPI --> Reward["Floating +XP, Toast / Level-Up Modal"]
    Reward -- "Post proof" --> Feed

    Sidekick -- "NL Log -> Checkboxes" --> CompleteAPI
    Feed -- "Resize -> R2 Signed PUT" --> PostAPI["POST /posts"]
```

---

## 5. Cool Visual Upgrade — Low-Poly / Pixel-Anime Quest Icons

Plain OS emojis look inconsistent across Windows, Android, and iOS — swapping them for a **cohesive set of simple low-poly or chibi-anime SVG/sprite icons** (e.g., 48×48px crisp icons in `frontend/src/assets/icons/`) instantly gives Nexus a real game identity.

### Where to Keep the Aesthetic Consistent
- **Style options (pick one and stay consistent):**
  - **Low-poly faceted SVG:** geometric triangles with subtle dark outlines and 2–3 flat shading tones — ultra-tiny file size, scales sharply on every screen, fits the `#1a1a2e` dark theme beautifully.
  - **Pixel-anime / chibi stickers (16×16 or 32×32 scaled with `image-rendering: pixelated`):** pairs naturally with `Press Start 2P` + `VT323` fonts and Minecraft-inspired avatars.
- **Keep a lightweight fallback emoji** in the config so AI-generated quests or newly added quests always have a sensible icon immediately.

### Complete Icon Concept Map (All 22 Quests in `quests.yaml`)

| Quest ID | Category | Fallback Emoji | Low-Poly / Pixel-Anime Icon Idea | Rarity Tier |
|---|---|---|---|---|
| `ml_study` | `main` | 🧠 | Glowing low-poly neural crystal / glowing brain-orb | **Epic** (150 XP) |
| `dsa_practice` | `main` | ⚔️ | Pixel katana slicing a binary tree node | **Rare** (100 XP) |
| `open_source_pr` | `main` | 🚀 | Low-poly rocket launching a glowing git merge star | **Epic** (200 XP) |
| `security_research` | `main` | 🛡️ | Faceted cyber-shield with a keyhole / visor | **Epic** (150 XP) |
| `deep_work_block` | `main` | ⏳ | Arcane hourglass glowing magenta/cyan | **Rare** (120 XP) |
| `read_paper` | `side` | 📜 | Tied anime-style magic scroll with wax seal | **Common** (60 XP) |
| `code_review` | `side` | 🔎 | Crystal magnifying lens over code lines | **Common** (40 XP) |
| `write_note` | `side` | ✒️ | Pixel feather quill with glowing ink spark | **Common** (50 XP) |
| `side_project` | `side` | 🔧 | Low-poly glowing wrench & tiny mecha gear | **Common** (70 XP) |
| `workout` | `health` | 💪 | Low-poly heavy dumbbell with aura spark | **Rare** (80 XP) |
| `run` | `health` | 👟 | Winged anime sneaker with wind streak | **Common** (70 XP) |
| `sleep_8h` | `health` | 🌙 | Crescent moon with tiny pixel stars & pillow | **Common** (40 XP) |
| `meal_prep` | `health` | 🍱 | Pixel bento box / steaming anime ramen bowl | **Common** (30 XP) |
| `meditate` | `health` | 🧘 | Floating low-poly lotus flower with soft halo | **Common** (30 XP) |
| `read_book` | `leisure` | 📖 | Open fantasy tome with warm bookmark | **Common** (30 XP) |
| `game_session` | `leisure` | 🎮 | Retro pixel gamepad with glowing buttons | **Common** (20 XP) |
| `social_hangout` | `leisure` | ☕ | Two clinking pixel mugs / campfire spark | **Common** (40 XP) |
| `creative_hobby` | `leisure` | 🎨 | Low-poly paint palette / glowing music note | **Common** (30 XP) |
| `skipped_workout` | `penalty` | 💔 | Cracked red heart / broken dumbbell | **Penalty** (−30 XP) |
| `doomscroll` | `penalty` | 🌀 | Hypnotic purple spiral phone screen | **Penalty** (−40 XP) |
| `missed_deadline` | `penalty` | ⏰ | Cracked alarm clock with steam puff | **Penalty** (−50 XP) |
| `junk_food_binge` | `penalty` | 🍟 | Gremlin burger / red-tinted soda cup | **Penalty** (−20 XP) |

### Suggested Icons for Combos, Achievements & Shop
- **Combos (`combos.yaml`):**
  - `morning_warrior` → Rising golden sun behind a crossed sword & dumbbell
  - `deep_work_ultra` → Overcharged blue lightning crystal
  - `health_nut` → Glowing emerald heart-apple
  - `perfect_day` → 4-color elemental diamond star (one facet per category)
- **Achievements (`achievements.yaml`):**
  - `pr_veteran` → Silver/gold git-merge medal
  - `dsa_grinder` → Obsidian blade badge
  - `marathoner` → Winged Hermes-style boot crest
  - `bookworm` → Floating enchanted grimoire
  - `century_streak` → Phoenix flame crown
  - `iron_will` → Forged anvil emblem
- **Shop (`shop.yaml`):**
  - `code_shield` → Translucent cyan hex-barrier shield
  - `avatar_creeper` → Pixel Creeper head sprite
  - `trophy_frame_gold` → Ornate faceted gold corner frame

### Clean Code Pattern (`frontend/src/questVisuals.ts`)

Store all icon mappings in **one central config file** so components stay simple and never scatter emojis everywhere:

```ts
export type Rarity = 'common' | 'rare' | 'epic' | 'penalty'

export interface QuestVisual {
  icon: string        // path to /icons/quests/<id>.svg (low-poly / pixel-anime)
  emoji: string       // fallback if SVG isn't created yet
  accent: string      // border/glow color variable
  rarity: Rarity
}

export const CATEGORY_VISUALS: Record<string, { label: string; emoji: string; accent: string }> = {
  main:    { label: 'Main Quests', emoji: '⚔️', accent: '#e94560' },
  side:    { label: 'Side Quests', emoji: '🧭', accent: '#38bdf8' },
  health:  { label: 'Health',      emoji: '💚', accent: '#4ade80' },
  leisure: { label: 'Leisure',     emoji: '🎲', accent: '#c084fc' },
  penalty: { label: 'Penalties',   emoji: '⚠️', accent: '#f87171' },
}

export function rarityForXp(xp: number): Rarity {
  if (xp < 0) return 'penalty'
  if (xp >= 150) return 'epic'
  if (xp >= 80) return 'rare'
  return 'common'
}
```

> **Tip:** Start with the fallback emojis today + a tiny `<QuestIcon questId={q.id} category={q.category} />` component, then swap in custom low-poly/pixel-anime SVGs one by one without changing a single line in `QuestBoard`.

---

## 6. Extra Polish Ideas Worth Adding

Small, high-delight features that fit a private friend-group RPG without causing scope creep:

1. **Rarity glow frames on quest cards** — `Common` (subtle slate), `Rare` (cyan edge), `Epic` (magenta/gold pulse) derived directly from XP value. Makes big wins feel weighty.
2. **Evolving Streak Flame** — change the HUD flame color/sprite as the streak hits milestones from Sprint 2: `1–2d` warm orange → `3–6d` bright flame → `7–13d` blue fire → `14–29d` purple aura → `30–59d` crimson phoenix → `60–99d` golden starfire → `100d+` crowned legend flame.
3. **"1 Away!" Combo Pulse** — if completing *one* more quest triggers a combo, highlight that quest card with a small badge (`Triggers Morning Warrior! +50 XP`).
4. **Floating `+XP` / `+coins` & Micro-confetti** — lightweight CSS keyframe animation on completion (no heavy library needed) + optional 8-bit beep/chime toggle.
5. **1-Tap "Post Proof" Bridge** — right on a newly completed quest card or toast, show a `📸 Post proof` link that navigates to `/feed?quest=<id>` with the quest pre-tagged.
6. **Avatar Aura by Rank Tier** — even with just `steve` / `creeper`, give the avatar frame a subtle evolving aura (`Novice` wood → `Apprentice` stone → `Journeyman` iron → `Artisan` emerald → `Expert` diamond → `Master` amethyst → `Grandmaster` gold → `Legend` prismatic).
7. **Compact "Quick Log" Drawer** — a floating `+` button on mobile to jump straight to today's top uncompleted/pinned quests (and later to the AI natural-language logger).

---

## 7. Pre-Page Bug Fixes Checklist

Fix these existing mismatches before splitting `AppContent.tsx` into pages:

- [ ] Wire up `screen` / routing in [AppContent.tsx](../frontend/src/AppContent.tsx) (currently declared but unused).
- [ ] Update category icons & separate `penalty` quests in [QuestBoard.tsx](../frontend/src/components/QuestBoard.tsx) (`main`, `side`, `health`, `leisure`, `penalty` — penalties must call `POST /penalties/{id}`, not show a green "Complete Quest" button).
- [ ] Map avatar slugs (`"steve"`, `"creeper"`) to real local sprites/emojis in [CharacterPanel.tsx](../frontend/src/components/CharacterPanel.tsx) instead of `<img src={userState.avatar} />`.
- [ ] Align the XP bar formula in [HUD.tsx](../frontend/src/components/HUD.tsx) with [app/engine/levels.py](../app/engine/levels.py) (or expose `xp_in_current_level` and `xp_for_next_level` from `GET /me/state`).
- [ ] Extend [api.ts](../frontend/src/api.ts) with `applyPenalty`, `deletePost`, `cursor` param on `fetchFeed`, and `questId` param on `uploadPost`.

---

## 8. Recommended Build Order

1. Fix the 5 mismatches above + add routing and bottom/top nav shell
2. Split existing screen into **Quests (`/`)**, **Leaderboard (`/leaderboard`)**, and **Feed (`/feed`)**
3. Create `questVisuals.ts` + `<QuestIcon />` (emojis first → drop in low-poly/pixel-anime SVGs progressively) + rarity borders + `"1 Away!"` combo nudge
4. Build **History (`/history`)** using the already-live `GET /me/history`
5. When Sprint 5 backend lands → add **Login/Signup (`/login`, `/signup`)** and **Profile (`/profile`)**
6. Add **Shop (`/shop`)**, **Boss Battle**, **AI Sidekick (`/sidekick`)**, and **Admin (`/admin`)** as their backend routes go live
