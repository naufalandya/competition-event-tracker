# Competition & Event Tracker

Zero-dependency Node.js web application for tracking engineering hackathons, innovation competitions, deadlines, prize pools, and submission schedules — with built-in `.ics` calendar export and persistent JSON storage.

## Key Features

- **Zero External Dependencies:** Built strictly on native Node.js modules (`http`, `fs`, `path`, `url`) for instant startup and minimal resource footprint.
- **Full CRUD REST API:** Create, filter, update, highlight, and archive events backed by structured JSON storage (`data/events.json`).
- **Calendar Export (`.ics`):** Generates RFC-compliant iCalendar files directly from tracked deadlines.
- **Clean Web Dashboard:** Responsive static frontend (`public/`) with category filtering, status badges, search, and deadline sorting.
- **Background Daemon Scripts:** Includes optional Windows startup/daemon scripts (`start.bat`, `stop.bat`, `install-startup.ps1`).

## Repository Layout

```text
.
├── server.js              # Native Node.js HTTP server & REST API (default port 7000)
├── data/
│   └── events.json        # Structured event dataset
├── public/
│   ├── index.html         # Dashboard UI
│   ├── app.js             # Frontend state, filtering & API client
│   ├── style.css          # Responsive layout styles
│   └── favicon.svg
└── *.bat / *.ps1 / *.vbs  # Optional Windows launch & startup helpers
```

## Quickstart

```bash
# Start server (requires Node.js 18+)
node server.js

# Custom port
PORT=7070 node server.js
```

Open **`http://localhost:7000`** in your browser.
