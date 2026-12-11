<div align="center">

<img src="src/assets/logo_transparent.png" alt="Nihongo Playground Logo" width="88" height="88" />

# Nihongo Playground ⛩️

### **The Gamified JLPT N5–N1, NAT-TEST & JFT-Basic Japanese Adventure Platform**

*Conquer 68+ official past exams, digitized Japanese textbooks, FSRS-5 spaced repetition, in-browser Anki `.apkg` decks, and animated KanjiVG stroke orders — all inside one joyful, zero-paywall web app.*

<p>
  <a href="https://shahsudip.github.io/nihongo_playground/"><img src="https://img.shields.io/badge/Live%20App-Launch%20Now-10b981?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Live App" /></a>
  <a href="https://github.com/shahsudip/nihongo_playground/stargazers"><img src="https://img.shields.io/github/stars/shahsudip/nihongo_playground?style=for-the-badge&color=f59e0b" alt="GitHub Stars" /></a>
  <a href="https://github.com/shahsudip/nihongo_playground/network/members"><img src="https://img.shields.io/github/forks/shahsudip/nihongo_playground?style=for-the-badge&color=38bdf8" alt="GitHub Forks" /></a>
</p>

<p>
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 19" />
  <img src="https://img.shields.io/badge/Vite-7-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite 7" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-3-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/FSRS--5-Spaced_Repetition-10B981?style=flat-square" alt="FSRS-5" />
  <img src="https://img.shields.io/badge/Firebase-Auth_%26_Firestore-FFCA28?style=flat-square&logo=firebase&logoColor=black" alt="Firebase" />
  <img src="https://img.shields.io/badge/JLPT-N5_to_N1-EF4444?style=flat-square" alt="JLPT N5 to N1" />
</p>

**[Live Website](https://shahsudip.github.io/nihongo_playground/)** · **[Screenshots](#-live-screenshots)** · **[Features](#-what-makes-nihongo-playground-different)** · **[Architecture](#-architecture)** · **[Quick Start](#-quick-start)**

</div>

---

## 📸 Live Screenshots

<table>
  <tr>
    <td align="center" width="50%">
      <strong>Daylight Gamified Landing &amp; Playable 10-Sec JLPT Quest</strong><br/><br/>
      <img src="docs/screenshots/live_landing.png" alt="Nihongo Playground Daylight Gamified UI" />
    </td>
    <td align="center" width="50%">
      <strong>Dark Mode &amp; Instant XP Feedback</strong><br/><br/>
      <img src="docs/screenshots/live_landing_dark.png" alt="Nihongo Playground Dark Mode UI" />
    </td>
  </tr>
  <tr>
    <td align="center" colspan="2">
      <strong>Interactive 2D Japanese Island Adventure Map (<code>/levels/n3</code>)</strong><br/><br/>
      <img src="public/images/adventure_map_bg.jpg" alt="Interactive Japanese Island Adventure Map" width="72%" />
    </td>
  </tr>
</table>

---

## ✨ What Makes Nihongo Playground Different?

Most Japanese study apps split your workflow across 5 separate subscriptions — one for Kanji, one for Anki, one for past papers, and physical books for reading. **Nihongo Playground unifies the entire JLPT journey into a single fast, gamified workspace:**

| Pillar | What's Inside |
| :--- | :--- |
| **🗺️ Gamified Adventure Islands** | 5 dedicated worlds (**N5 Sakura Village → N4 Bamboo Valley → N3 Kyoto Bridge → N2 Tokyo Citadel → N1 Mt. Fuji Summit**) with an interactive 2D island map, daily quests, Shiba Sensei mascot, and Hanko `済` stamps. |
| **🏛️ 68+ Official Past Exams (2010–2025)** | Real JLPT past exam sessions across N5–N1 with authentic **180-point scaled scoring**, section pass minimums (`≥ 19/60`), year filters, and full bilingual Kaisetsu explanations. |
| **📚 15+ Digitized Textbooks & Sprints** | **Shin Kanzen Master** (Reading & Listening), **Speed Master**, **Sou Matome**, **Zenkamoku N1/N2/N3**, **Shin Nihongo 500 Mon**, **Power Drill**, **Chokuzen Taisaku**, and **Tango 2000–3000** with authentic stationery, flyer, and audio layouts. |
| **✍️ Universal KanjiVG Stroke Order (N5–N1)** | Automatic stroke-by-stroke Kanji animation right inside the top hero card across **all 5 levels**, paired with live search, **Hide Meanings** self-test blur mode, and Web Speech Japanese pronunciation. |
| **🎯 Gemini JLPT Kanji Check** | Level-based **20-question generated exam** focused on `問題1 漢字読み` and `問題2 表記`, grounded in the selected level's Firebase Kanji and Vocabulary lists. Each question includes its own explanation; generated questions are not official past-paper items. |
| **⚡ FSRS-5 & In-Browser Anki `.apkg`** | Powered by `ts-fsrs` (FSRS-5) + `sql.js` WebAssembly so you can study Core decks or drop **any custom `.apkg` Anki deck** directly in your browser without installing desktop software. |

---

## 🏗️ Architecture

```mermaid
flowchart LR
    U[Learner Browser] --> UI[React 19 + Vite 7 + Tailwind CSS]
    UI --> MAP[Gamified Adventure Shell & 2D Island Map]
    UI --> EXAM[JLPT / NAT / JFT Exam Engine & Past Papers]
    UI --> SRS[FSRS-5 Scheduler + sql.js .apkg Reader]
    UI --> KANJI[KanjiVG Auto-Stroke Animator + Web Speech]
    UI --> FB[(Firebase Auth & Cloud Firestore)]
    UI -. Optional BYOK .-> AI[Gemini 2.5 Flash Hard-Mode Generator]
```

### Project Structure

```text
nihongo_playground/
├── docs/screenshots/          # Real live website screenshots (light & dark)
├── public/
│   ├── data/                  # 68+ JLPT past exams, mock tests & audio assets
│   └── images/                # Illustrated Adventure Map & digitized book scans
├── scripts/                   # Automated data & ruby-tag integrity verifiers
└── src/
    ├── components/            # Gamified Shell, Landing, Island Map, Lists, Exam Runners, Book Viewers
    │   └── ui/                # AdventureArtwork, JapaneseAdventureMap, KanjiStrokeAnimator, SafeHtml
    ├── data/                  # Digitized textbook JSONs & curated NAT/JFT/JLPT banks
    └── utils/                 # FSRS-5 engine, Level Check engine, Gemini Hard Mode, Markdown formatter
```

---

## 🚀 Quick Start

### Prerequisites
* **Node.js** `v18+` and **npm**

### 1. Clone & Install

```bash
git clone https://github.com/shahsudip/nihongo_playground.git
cd nihongo_playground
npm install
```

### 2. Run Locally

```bash
npm run dev
```

Open `http://localhost:5173/nihongo_playground/` in your browser.

### 3. Production Build & Data Integrity Checks

```bash
npm run lint
npm run verify:shinkanzen
npm run verify:speedmaster
npm run build
```

> [!NOTE]
> **Firebase & Optional Gemini API Key**:
> - Configure your Firebase project (Google Auth + Cloud Firestore) in `src/firebaseConfig.js`.
> - `/check-level` requires your Gemini API key to generate new Kanji reading and writing questions. The key is stored only in your browser's `localStorage`, never committed to git.

---

## 🗺️ Roadmap

- [x] Gamified Adventure UI (Left Icon Rail, Pastel Sky Shell, 2D Island Map, Light/Dark Parity)
- [x] Universal KanjiVG Auto-Stroke Animation across N5–N1
- [x] Level-Based Gemini JLPT Kanji reading and writing check with question-specific explanations
- [x] 68+ Official JLPT Past Exams & 15+ Digitized Textbooks with Automated CI Audits
- [ ] Gamified Exam & Reading Split-Pane Runner (50/50 passage + question view)
- [ ] Multiplayer Kanji Clash Card Battle Mode

---

## 🤝 Contributing & Support

Contributions, bug reports, and JLPT dataset improvements are always welcome!

1. Fork the repository
2. Create your feature branch (`git checkout -b feat/amazing-feature`)
3. Run `npm run lint` and `npm run build`
4. Open a Pull Request

<div align="center">

### ⭐ If Nihongo Playground helps you pass the JLPT, please give it a **Star**!

It helps other Japanese learners discover the project and keeps development going. 🇯🇵✨

</div>
