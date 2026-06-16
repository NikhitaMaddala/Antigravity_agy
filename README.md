# 📊 BigQuery Release Notes Explorer & Tweeter

A premium web application built with **Python Flask** and **plain vanilla HTML, CSS, and JavaScript** that fetches official Google Cloud BigQuery Release Notes, parses them into granular updates, and provides interactive tools to bookmark, annotate, and Tweet about them.

---

## 🔗 Quick Links
- **Local Application URL**: [http://127.0.0.1:5000](http://127.0.0.1:5000)
- **GitHub Repository URL**: [https://github.com/NikhitaMaddala/Antigravity_agy](https://github.com/NikhitaMaddala/Antigravity_agy)

---

## 🎨 Core Features

### 1. Granular Release Note Parsing
Google compiles daily release notes into single entries. The backend uses **BeautifulSoup** to break down these logs by `<h3>` header tags into individual cards (Features, Issues, Deprecations, Betas) so you can tweet about specific granular updates rather than a whole day's log.

### 2. Live Analytics Dashboard
Displays real-time counters representing:
- **Total Notes**: Total updates loaded in the system.
- **Features**: Count of feature addition notices.
- **Issues**: Count of bugs, outages, or temporary blockages.
- **Starred**: Total count of your bookmarked notes.

### 3. Month-Grouped Timeline Layout
Release cards are nested chronologically in a visual tree layout grouped by month (e.g. *June 2026*), with custom category colors and indicator nodes.

### 4. Star / Bookmark Curations
Bookmark updates using the star button. Starred items are saved in the browser's `localStorage` and can be filtered dynamically using the **⭐ Starred** filter badge.

### 5. Personal Notepad Annotations
Annotate specific release cards. Typing inside the composer automatically saves comments to browser storage. Note snippets display on card faces, and note text is fully integrated into the live search index.

### 6. Dynamic Tweet Composer & Templates
Generate character-length validated tweets:
- **Style Templates**: Switch between **📢 Direct** (standard), **🔬 Technical** (includes hashtags), and **🚀 Exciting** (hype template).
- **Draft Editor**: Custom text box with a reactive circular progress ring checking standard 280 character constraints.
- **Append note button**: Inject your custom annotations directly into the tweet with a single click.

### 7. JSON & CSV File Exporters
Download filtered or searched release lists as standard CSV/JSON spreadsheets using browser-native Blob streams.

### 8. Offline Fallback Mode
If you run the app offline or the Google feed is unreachable, the system will serve five highly detailed pre-loaded updates (`FALLBACK_UPDATES`) with warning prompts instead of crashing.

---

## 🛠️ Tech Stack & Dependencies

- **Backend**: Python 3.11+
  - `Flask`
  - `feedparser`
  - `requests`
  - `beautifulsoup4`
- **Frontend**: Vanilla ES6 JavaScript, HTML5, CSS3 Custom Properties (variables)

---

## 🚀 How to Run Locally

### 1. Install Dependencies
```bash
pip install Flask feedparser requests beautifulsoup4
```

### 2. Run the Server
```bash
python app.py
```

### 3. Open the App
Go to [http://127.0.0.1:5000](http://127.0.0.1:5000) in your web browser.
