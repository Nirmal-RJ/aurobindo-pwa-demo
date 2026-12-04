# SST Spider Solitaire — Game Flow & Developer Handoff

## 1. Game Overview

**SST Spider Solitaire** is a mobile-first educational solitaire card game built for QC analysts to master the **7 System Suitability Testing (SST — TPSSRRR) parameters**, their **Objectives**, and their **Acceptance Limits**.

Instead of classic 13-card (`K → A`) Spider Solitaire runs that are too cramped for phones, players match **SST Parameter pairs (Basic)** and **3-card SST chains (Advanced / Pro)** directly on solitaire columns. When matching cards are stacked together, they animate with a sparkle/chime and fly up into a top **Collected Strip** (incrementing each parameter's found count, e.g., `%RSD: 1`), uncovering face-down cards underneath.

---

## 2. Card Data (7 SST — TPSSRRR Sets)

| # | Parameter (Card A) | Objective (Card B) | Acceptance Limit (Card C — Advanced & Pro) |
|---|---|---|---|
| 1 | `%RSD` | `Precision` | `≤ 2.0%` |
| 2 | `Resolution` | `Separation` | `≥ 2.0` |
| 3 | `Plate Count` | `Efficiency` | `≥ 2000` |
| 4 | `Tailing Factor` | `Peak Symmetry` | `≤ 2.0` |
| 5 | `Retention Time` | `Peak Confirmation` | `Matches Std` |
| 6 | `Standard Agreement` | `Consistency` | `98% – 102%` |
| 7 | `Signal to Noise Ratio` | `Sensitivity` | `≥ 10` |

> **Visual Tip**: Color-code card types subtly (e.g., Gold/Amber border for **Parameters**, Teal/Blue for **Objectives**, Emerald/Purple for **Acceptance Limits**) so players can scan the board quickly on small mobile screens.

---

## 3. Core Gameplay Mechanics (Page 4)

### 3.1 Board Layout
- **Top Bar**:
  - Top-left: Global `✕` button (returns to `#/games` or `#/rc-games` based on `?from=games|rc-games`).
  - Top-right: Audio Mute toggle + Countdown Timer (`03:00`).
  - **Collected Strip**: Compact row of the 7 SST parameter badges showing live cleared counts (e.g., `%RSD: 1/2`, `Resolution: 0/2`, …).
- **Main Solitaire Tableau**:
  - **5 or 6 vertical columns** of cards.
  - Lower cards start **face-down**; the top card of each column is **face-up**.
- **Holding Slot (1–2 Free Cells)** *(Basic & Advanced)*:
  - Allows parking 1 face-up card temporarily to uncover hidden cards underneath.
- **Bottom Action Bar**:
  - **Undo** button (reverts the last non-clearing move).
  - **Hint** button *(optional, Basic/Advanced only)* — briefly highlights a valid match on the board.
  - **Deal Pile** (bottom-right): Tapping deals 1 fresh face-up card onto each column (until the draw deck is empty).

### 3.2 Controls (Mobile-First)
- Support **both** **Drag & Drop** and **Tap-to-Select → Tap-Destination** (essential on small mobile screens).
- Disable accidental iOS Safari double-tap zoom and pinch-zoom (`touch-action: manipulation`, `gesturestart`/`dblclick`/`touchend` guards).

### 3.3 Valid Moves & Match-to-Clear Rules
1. **Matching Drop (Clears & Collects)**:
   - **Basic (2-Card Pairs)**: Drop **`Objective`** onto its matching **`Parameter`** (or **`Parameter`** onto **`Objective`**, e.g., `Precision` ↔ `%RSD`).
   - **Advanced & Pro (3-Card Chains)**: Stack **`Parameter` → `Objective` → `Acceptance Limit`** (e.g., `%RSD` → `Precision` → `≤ 2.0%`).
     - When 2 matching cards from the same set link, they snap together as a locked mini-stack.
     - When the 3rd matching card lands on the pair, the full 3-card chain clears!
   - **Match Animation**:
     1. Matched cards flash gold with a quick sparkle burst + positive chime SFX.
     2. Cards collapse and fly up into the matching parameter badge in the top **Collected Strip**.
     3. That parameter's counter increments (e.g., `%RSD: 1` → `%RSD: 2`).
     4. Any face-down card uncovered underneath immediately **flips face-up**.
2. **Temporary Parking (Strategy Move — No Penalty)**:
   - Any face-up card may be moved into an **empty column** or an open **holding slot** to uncover hidden cards.
3. **Wrong Match (Penalty / Fail)**:
   - Dropping a non-matching card onto another card triggers a red shake + **"Wrong Match!"** popup showing the mismatched labels, snaps the card back to its original column, and applies the level's penalty.

---

## 4. Level Progression, Winning & Losing Conditions

| Level | Set Type | Goal to Win | Time Limit | Holding Slots | Wrong Match Penalty | Unlock / Star Rule |
|---|---|---|---|---|---|---|
| **Basic** | 2-card pairs (`Param + Obj`) | Clear **14 pairs** (2 sets of all 7) | **3 min** (`03:00`) | 2 slots | **`-5s`** + Wrong Match popup | **3 cumulative Basic stars** → Unlocks **Advanced** |
| **Advanced** | 3-card chains (`Param + Obj + Limit`) | Clear **14 chains** (2 sets of all 7) | **3 min** (`03:00`) | 1 slot | **`-10s`** + Wrong Match popup | **3 cumulative Advanced stars** → Unlocks **Pro** |
| **Pro** | 3-card chains (`Param + Obj + Limit`) | Clear **14 chains** with **0 mistakes** | **3 min** (`03:00`) | 0 slots | **1 mistake = Instant Game Over** | **+1 Pro Star** per perfect run, **10/10 daily cap** (resets daily) |

### 4.1 Persistence Rules (`localStorage`)
- **Basic & Advanced stars** are **cumulative** (not reset on Time's Up) and unlocks are **permanent** once earned.
- **Pro daily stars** (`0/10` → `10/10`) reset to `0` on the next calendar day (`YYYY-MM-DD`). Returning players who unlocked Pro start on **Pro** with `0/10` stars the next day.
- After reaching `10/10` Pro stars for the day, players can still **Keep Practising**, but no additional stars are recorded until tomorrow.

### 4.2 Exact Winning Condition
- All required SST pairs/chains are cleared (tableau + deal pile emptied) **before the timer reaches `00:00`** (and with **0 mistakes** in Pro).

### 4.3 Exact Losing Conditions
1. **Time's Up (`00:00`)**: Timer hits zero (naturally or via `-5s` / `-10s` penalties) before all sets are cleared.
2. **Mistake in Pro Level**: Any single wrong-match drop immediately ends the run (**Level Failed**).
3. **Deadlock (No Valid Moves Left)**: If the Deal Pile is empty, holding slots are full, and no legal match or empty column exists, notify **"No Moves Left!"** and offer **Undo** or **Retry**.

---

## 5. Page-by-Page Screen Flow (16 Pages)

| Page | Screen | Behavior & Buttons |
|---|---|---|
| **Page 1** | **Landing / Loader** | Game title, real concurrent image preloader (`0% → 100%`), `Next` button. First-time players go to **Page 2**; returning players go straight to **Page 3**. |
| **Page 2** | **Demo (2.1 & 2.2 GIFs)** | 2 animated demo slides with progress dots & `Next` button: (2.1) Matching `%RSD` + `Precision` flying into top counter; (2.2) Flipping hidden cards, parking in empty column/holding slot, and using Deal Pile. |
| **Page 3** | **Level Select Hub (Home)** | Shows `BASIC`, `ADVANCED`, `PRO` cards. Locked levels show padlock overlay; newly unlocked level plays unlock animation; completed levels show `Completed` badge. Buttons: `Play` (starts selected level) and `Demo` (opens Page 2). |
| **Page 4** | **Main Gameplay** | Active solitaire board (see Section 3). |
| **Page 5** | **Basic Mistake Popup** | Overlay over blurred board: **"WRONG MATCH! -5 Seconds"** showing the 2 mismatched labels. Pauses timer for `1.5s`, then auto-dismisses and resumes play. |
| **Page 6** | **Basic Time's Up** | Shows dynamic progress (`X of 14 sets cleared`) + `Home` (Page 3) & `Retry` (fresh Basic run). |
| **Page 7** | **Basic Star Earned (1–2/3)** | Lights up earned star (`1/3` or `2/3`). Buttons: `Play Again` (Basic) & `Home` (Page 3). |
| **Page 8** | **Basic Cleared — Advanced Unlocked (3/3)** | Celebration screen. Buttons: `Play Advanced` (starts Advanced) & `Home` (Page 3). |
| **Page 9** | **Advanced Mistake Popup** | Overlay: **"WRONG MATCH! -10 Seconds"** showing mismatched labels. Pauses `1.5s`, then resumes. |
| **Page 10** | **Advanced Time's Up** | Dynamic `X of 14 sets cleared` + `Home` (Page 3) & `Retry` (Advanced). |
| **Page 11** | **Advanced Star Earned (1–2/3)** | Lights up earned star (`1/3` or `2/3`). Buttons: `Play Again` (Advanced) & `Home` (Page 3). |
| **Page 12** | **Advanced Cleared — Pro Unlocked (3/3)** | Celebration screen. Buttons: `Play Pro` (starts Pro) & `Home` (Page 3). |
| **Page 13** | **Pro Level Failed** | Instant fail overlay on 1st mistake showing what didn't match. Buttons: `Retry` (Pro) & `Home` (Page 3). |
| **Page 14** | **Pro Time's Up** | Dynamic `X of 14 sets cleared` + `Home` (Page 3) & `Retry` (Pro). |
| **Page 15** | **Pro Perfect Round (`1/10` – `9/10`)** | Awards `+1 Pro Star`, shows dynamic `X/10` daily counter + `Play Again` (Pro). |
| **Page 16** | **Pro Daily Cap (`10/10`)** | *"Daily stars earned! Earn stars again tomorrow. You can still play to practise."* Buttons: `Keep Practising` (unscored Pro run) & `Home` (Page 3). |

---

## 6. Repo Architecture & Developer Checklist (`aurobindo-pwa`)

Follow the exact structure used by `assets/wanted-scripts/` and `assets/7-steps-scripts/`:

```text
assets/sst-solitaire-scripts/
  sst-solitaire.html         # All screens, preloader, viewport/PWA meta tags
  sst-solitaire.css          # Responsive mobile-first layout, card & match animations
  sst-solitaire-core.js      # Pure game engine (deck, moves, chain clear, undo, deadlock, progression)
  sst-solitaire-audio.js     # Web Audio SFX + BGM with iOS Safari unlock
  sst-solitaire.js           # UI controller, drag/tap handlers, timer, localStorage
assets/sst-solitaire-assets/ # Pagewise WebP/GIF/MP3 assets
tests/sst-solitaire.test.cjs # Node unit tests (`node --test tests/sst-solitaire.test.cjs`)
```

### Recommended 4-Milestone Build Plan
1. **Milestone 1 — Pure Engine & Unit Tests**:
   - Build `sst-solitaire-core.js` + `tests/sst-solitaire.test.cjs` first (zero DOM dependencies).
   - Verify deck generation, legal/illegal matches (2-card Basic & 3-card Adv/Pro), automatic face-down flip, undo stack, deadlock detection, cumulative Basic/Advanced unlocks, and daily-resetting Pro `10/10` star cap.
2. **Milestone 2 — Playable Greybox Mobile Prototype**:
   - Build a clean playable board with plain styled cards (no waiting for final art) and test on a 375px phone for card readability, drag + tap ergonomics, and top-strip fly-up animations.
3. **Milestone 3 — Final Art, Audio & 16-Page Flow**:
   - Wire all 16 pages, concurrent asset preloader (skip `img.decode()` on `.gif`), audio unlock/BGM, and first-time auto-demo.
4. **Milestone 4 — Integration & QA**:
   - Add the new game **first** in both **Games** and **RC Games** in `index.html` (per `AGENTS.md`).
   - Add `Cache-Control: no-cache, no-store, must-revalidate` for `/assets/sst-solitaire-*/**` in `firebase.qc-core.json` and SW bypass in `sw.js`.
   - Do **not** modify any existing games.
   - Sync to `dist/qc-core/` and verify zero missing assets, zero iOS double-tap zoom, and all tests passing.
