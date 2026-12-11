# Nihongo Playground ⛩️ — Gamified JLPT Adventure Platform

An interactive **JLPT N5–N1, NAT-TEST, and JFT-Basic** Japanese learning web application featuring a **Gamified Adventure UI** (chunky 3D tactile buttons, winding island study maps, Shiba Sensei mascot, Hanko `済` stamps, and full light/dark mode parity), 68+ official past exams, digitized Japanese textbooks, Anki `.apkg` browser playback, FSRS-5 spaced repetition, and an optional **Gemini AI Hard Mode** Kanji & Vocabulary exam generator.

> **Live Website**: [https://shahsudip.github.io/nihongo_playground/](https://shahsudip.github.io/nihongo_playground/)

---

## Real Website Screenshots (Light & Dark Gamified Adventure UI)

| Live Daylight Landing & 10-Second JLPT Quest | Live Dark Mode & Interactive Quiz Feedback |
| :---: | :---: |
| ![Live Gamified Landing Page](docs/screenshots/live_landing.png) | ![Live Dark Mode Landing Page](docs/screenshots/live_landing_dark.png) |

---

## Key Features

### 🗺️ Gamified Adventure Study System
* **Global Icon Rail & World Switcher**: Persistent desktop icon rail (`Levels`, `SRS Review`, `Books`, `Anki Decks`, `Level Check`, `Profile`), live JLPT countdown pill, one-click `N5`–`N1` world switcher, and thumb-friendly mobile bottom tab bar.
* **5 JLPT Adventure Islands**: `N5 Sakura Village`, `N4 Bamboo Valley`, `N3 Kyoto Bridge`, `N2 Tokyo Citadel`, and `N1 Mt. Fuji Summit` — each rendered as a winding landmark trail (`Kanji Village → Vocab Market → Grammar Bridge → Practice Arena → Past Exam Shrine`) alongside a sticky **Shiba Sensei & Daily Quests** panel.
* **Kanji Village, Vocab Market & Grammar Bridge**: Dark-mode-safe tactile cards with live search, **Hide Meanings / Hide English** self-test blur toggles, animated stroke-order replay, Japanese Web Speech audio pronunciation, and keyboard `← / →` detail flipping.

### 🏛️ Level-Based JLPT / NAT / JFT Kanji & Vocabulary Check (`/check-level`)
* **Strict Moji-Goi Exam Structure**: Select `N5`, `N4`, `N3`, `N2`, or `N1` to launch a **20-question mixed Kanji & Vocabulary exam** structured into the 4 official JLPT / NAT-TEST / JFT-Basic sections:
  * **Q1–Q5**: `問題1 漢字読み` (Kanji Reading)
  * **Q6–Q10**: `問題2 表記` (Kanji Orthography)
  * **Q11–Q15**: `問題3 文脈規定` (Context Vocabulary)
  * **Q16–Q20**: `問題4 言い換え・用法` (Paraphrase & Usage)
* **Sourced from Your Kanji & Vocab Lists**: Pulls directly from the selected level's Kanji List and Vocabulary List plus official past-exam Moji-Goi banks — with instant bilingual explanations on every answer.
* **🔥 Optional Gemini AI Hard Mode**: Paste your own Gemini API key locally in the browser (`localStorage` only, never committed to source control) to author difficult, high-trap Kanji & Vocabulary questions (rendaku/dakuten traps, lookalike kanji, collocation traps) with `【正解】` + `【誤答の罠】` explanations.

### 📚 Digitized Textbooks, Past Exams & Spaced Repetition
* **Japanese Book Library (`/books`)**: Shin Kanzen Master, Speed Master, Sou Matome, Zenkamoku N1/N2/N3, Shin Nihongo 500 Mon, Power Drill, Chokuzen Taisaku, and Tango with chapter progress bars and Hanko `済` completion stamps.
* **Official Past Exam Shrine (`/levels/:level/past-questions`)**: 68+ official JLPT past papers (2010–2025) with year filters, 180-point scaled scoring, and pass/retry tracking.
* **FSRS-5 Spaced Repetition & In-Browser Anki `.apkg` Viewer**: Study built-in Core decks or drop any custom `.apkg` file directly in the browser.

---

## Tech Stack

* **Frontend**: React 19, Vite 7, Tailwind CSS 3, React Router 7
* **Spaced Repetition & Decks**: `ts-fsrs` (FSRS-5), `sql.js`, `jszip` (in-browser `.apkg` reader)
* **Backend & Auth**: Firebase (Authentication + Cloud Firestore)
* **Optional AI Exam Authoring**: Google Gemini API (`gemini-2.5-flash` structured JSON output, client-side BYOK)

---

## Getting Started

### Prerequisites
* [Node.js](https://nodejs.org/) (v18+) and `npm`

### Installation & Local Development

```bash
git clone https://github.com/shahsudip/nihongo_playground.git
cd nihongo_playground
npm install
npm run dev
```

### Build & Lint Verification

```bash
npm run lint
npm run build
```

### Firebase Configuration
Configure your Firebase project credentials in `src/firebaseConfig.js` (Google Authentication + Cloud Firestore). Never commit private API keys or service-account credentials to git.
