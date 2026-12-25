/**
 * Master Event Tracker & Competition Hub Server
 * Port: 7000
 * Zero external dependencies: Uses native Node.js http, fs, path, url modules.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');

const PORT = process.env.PORT || 7000;
const DATA_FILE = path.join(__dirname, 'data', 'events.json');
const PUBLIC_DIR = path.join(__dirname, 'public');

// MIME types lookup
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.ics': 'text/calendar; charset=utf-8'
};

// Helper: Read events data
function getEvents() {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      return [];
    }
    const raw = fs.readFileSync(DATA_FILE, 'utf-8');
    return JSON.parse(raw);
  } catch (err) {
    console.error('Error reading events:', err);
    return [];
  }
}

// Helper: Save events data
function saveEvents(events) {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(events, null, 2), 'utf-8');
    return true;
  } catch (err) {
    console.error('Error saving events:', err);
    return false;
  }
}

// Helper: Generate .ics iCalendar format
function generateICS(events) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//EventTracker//Indonesia Competition & Hackathon Hub//ID',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Audit Hackathon & Bisnis Indonesia (2026-2027)'
  ];

  events.forEach(ev => {
    const dtStamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    const deadlineClean = (ev.deadline || ev.startDate || '2026-12-31').replace(/-/g, '');
    const startClean = (ev.startDate || ev.deadline || '2026-12-31').replace(/-/g, '');

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${ev.id}-${startClean}@eventtracker.local`);
    lines.push(`DTSTAMP:${dtStamp}`);
    lines.push(`DTSTART;VALUE=DATE:${startClean}`);
    lines.push(`DTEND;VALUE=DATE:${deadlineClean}`);
    lines.push(`SUMMARY:[${ev.categoryLabel || 'Event'}] ${ev.title}`);
    lines.push(`DESCRIPTION:${(ev.theme || '') + ' | Hadiah: ' + (ev.prize || '') + ' | Website: ' + (ev.website || '')}`);
    lines.push(`LOCATION:${ev.location || 'Indonesia'}`);
    lines.push(`URL:${ev.website || ''}`);
    lines.push('STATUS:CONFIRMED');
    lines.push('END:VEVENT');
  });

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

// Request Handler
const server = http.createServer((req, res) => {
  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname;
  const method = req.method;

  // Enable CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // --- API ROUTES ---

  // Health check
  if (pathname === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok', port: PORT, uptime: process.uptime(), time: new Date().toISOString() }));
    return;
  }

  // GET /api/events
  if (pathname === '/api/events' && method === 'GET') {
    let events = getEvents();
    const { category, search, status } = parsedUrl.query;

    if (category && category !== 'all') {
      events = events.filter(e => e.category === category);
    }
    if (status) {
      events = events.filter(e => e.status === status);
    }
    if (search) {
      const q = search.toLowerCase();
      events = events.filter(e => 
        (e.title && e.title.toLowerCase().includes(q)) ||
        (e.organizer && e.organizer.toLowerCase().includes(q)) ||
        (e.theme && e.theme.toLowerCase().includes(q)) ||
        (e.tags && e.tags.some(t => t.toLowerCase().includes(q)))
      );
    }

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(events));
    return;
  }

  // POST /api/events (Add event)
  if (pathname === '/api/events' && method === 'POST') {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try {
        const newEvent = JSON.parse(body);
        if (!newEvent.title) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Title is required' }));
          return;
        }

        const events = getEvents();
        newEvent.id = newEvent.id || 'custom-' + Date.now();
        newEvent.categoryLabel = newEvent.categoryLabel || 'Custom Tracker';
        newEvent.status = newEvent.status || 'OPEN';

        events.unshift(newEvent);
        saveEvents(events);

        res.writeHead(201, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(newEvent));
      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Invalid JSON payload' }));
      }
    });
    return;
  }

  // PUT /api/events/:id (Update event)
  if (pathname.startsWith('/api/events/') && method === 'PUT') {
    const id = pathname.replace('/api/events/', '');
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      try {
        const updateData = JSON.parse(body);
        const events = getEvents();
        const index = events.findIndex(e => e.id === id);

        if (index === -1) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Event not found' }));
          return;
        }

        events[index] = { ...events[index], ...updateData };
        saveEvents(events);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(events[index]));
      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Invalid JSON payload' }));
      }
    });
    return;
  }

  // DELETE /api/events/:id
  if (pathname.startsWith('/api/events/') && method === 'DELETE') {
    const id = pathname.replace('/api/events/', '');
    const events = getEvents();
    const filtered = events.filter(e => e.id !== id);

    if (filtered.length === events.length) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Event not found' }));
      return;
    }

    saveEvents(filtered);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, id }));
    return;
  }

  // Export .ICS
  if (pathname === '/api/export-ics') {
    const events = getEvents();
    const icsContent = generateICS(events);
    res.writeHead(200, {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'attachment; filename="hackathon-bisnis-tracker-2026-2027.ics"'
    });
    res.end(icsContent);
    return;
  }

  // --- STATIC FILE SERVING ---
  let filePath = path.join(PUBLIC_DIR, pathname === '/' ? 'index.html' : pathname);

  // Security check to avoid directory traversal
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Access Denied');
    return;
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      // Fallback to index.html for SPA routing
      const indexFallback = path.join(PUBLIC_DIR, 'index.html');
      fs.readFile(indexFallback, (errIdx, content) => {
        if (errIdx) {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          res.end('404 Not Found');
        } else {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(content);
        }
      });
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    fs.readFile(filePath, (readErr, content) => {
      if (readErr) {
        res.writeHead(500);
        res.end('Error loading file');
      } else {
        res.writeHead(200, { 'Content-Type': contentType });
        res.end(content);
      }
    });
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`====================================================`);
  console.log(`🚀 Master Event Tracker running on http://localhost:${PORT}`);
  console.log(`📡 Network: http://0.0.0.0:${PORT}`);
  console.log(`⏰ Time: ${new Date().toLocaleString('id-ID')}`);
  console.log(`====================================================`);
});
