require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const express = require('express');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

/**
 * Start the Taskflow Express server.
 * @param {object} [opts]
 * @param {number} [opts.port]    — port to listen on (default: env PORT or 3456)
 * @param {string} [opts.dataDir] — writable directory for JSON data files
 * @returns {Promise<import('http').Server>}
 */
function startServer(opts = {}) {
  const app = express();
  const PORT = opts.port || process.env.PORT || 3456;
  const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
  const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;
  const SPOTIFY_CLIENT_ID = process.env.SPOTIFY_CLIENT_ID || '';
  const SPOTIFY_CLIENT_SECRET = process.env.SPOTIFY_CLIENT_SECRET || '';
  const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
  const D = opts.dataDir || path.join(__dirname, 'data');
  const TASKS = path.join(D, 'tasks.json');
  const STREAKS = path.join(D, 'streaks.json');
  const USER = path.join(D, 'user.json');
  const SPOT = path.join(D, 'spotify.json');
  const POMO = path.join(D, 'pomodoro.json');

  app.use(express.json());
  app.use(express.static(path.join(__dirname, 'public')));
  app.get('/widget', (req, res) => res.sendFile(path.join(__dirname, 'public', 'widget.html')));
  if (!fs.existsSync(D)) fs.mkdirSync(D, { recursive: true });

const R = (f, d) => { try { return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : d; } catch { return d; } };
const W = (f, d) => fs.writeFileSync(f, JSON.stringify(d, null, 2), 'utf8');
const rT = () => R(TASKS, []);
const wT = t => W(TASKS, t);
const rS = () => R(STREAKS, { dates: [] });
const wS = s => W(STREAKS, s);
const rU = () => R(USER, { loggedIn: false });
const wU = u => W(USER, u);
const rSp = () => R(SPOT, { connected: false });
const wSp = s => W(SPOT, s);
const rP = () => R(POMO, { settings: { work: 25, short: 5, long: 15, autoStart: false }, history: [] });
const wP = p => W(POMO, p);
const today = () => new Date().toISOString().split('T')[0];

function recStreak() { const s = rS(); const d = today(); if (!s.dates.includes(d)) { s.dates.push(d); s.dates.sort(); wS(s); } }
function remStreak() { const s = rS(); if (!rT().filter(t => t.completed).length) { s.dates = s.dates.filter(x => x !== today()); wS(s); } }

function calcStreaks() {
  const s = rS(); const dates = [...new Set(s.dates)].sort().reverse();
  if (!dates.length) return { current: 0, best: 0, thisWeek: 0, totalDays: 0 };
  let cur = 0; const ck = new Date(); ck.setHours(0, 0, 0, 0);
  for (let i = 0; i < 365; i++) { const ds = ck.toISOString().split('T')[0]; if (dates.includes(ds)) { cur++; ck.setDate(ck.getDate() - 1); } else if (i === 0) { ck.setDate(ck.getDate() - 1); } else break; }
  let best = 0, run = 0, prev = '';
  for (const d of dates) { const e = prev ? new Date(new Date(prev).getTime() + 86400000).toISOString().split('T')[0] : d; if (d === e || !prev) run++; else run = 1; best = Math.max(best, run); prev = d; }
  const now = new Date(); const ws = new Date(now); ws.setDate(now.getDate() - now.getDay()); ws.setHours(0, 0, 0, 0);
  return { current: cur, best, thisWeek: dates.filter(d => new Date(d) >= ws).length, totalDays: dates.length };
}

function aiReviewLocal(task) {
  const f = (task.title + ' ' + (task.desc || '')).toLowerCase();
  const w = f.split(/\s+/).filter(x => x.length > 0);
  let cx = 0;
  cx += Math.min((f.match(/\b(and|or|also|plus|then|after|before|while|along with)\b/g) || []).length * 15, 30);
  cx += Math.min((f.match(/\d+[.)]\s|[a-z][.)]\s|(first|second|third|finally)\b/g) || []).length * 10, 20);
  cx += Math.min(w.length * 1.2, 18);
  cx += Math.min((f.match(/\b(do|make|fix|work on|handle|deal with|check|look into|update|review)\b/g) || []).length * 8, 8);
  cx += Math.min((f.match(/\b(code|program|develop|build|design|implement|integrate|deploy|debug)\b/g) || []).length * 7, 21);
  cx = Math.min(Math.round(cx), 100);
  let lv, cl, tm;
  if (cx <= 25) { lv = 'Simple'; cl = 'low'; tm = '15-30 min'; }
  else if (cx <= 50) { lv = 'Moderate'; cl = 'medium'; tm = '30-60 min'; }
  else if (cx <= 75) { lv = 'Complex'; cl = 'high'; tm = '1-3 hours'; }
  else { lv = 'Highly Complex'; cl = 'high'; tm = '3+ hours'; }
  let sg = [];
  if ((f.match(/\b(and|or|also)\b/g) || []).length >= 2) sg.push({ icon: 'fa-scissors', text: 'Contains multiple combined actions — split into separate focused tasks.' });
  if (/\b(meet|call|discuss|talk|sync|standup)\b/i.test(f)) sg.push({ icon: 'fa-clock', text: 'Meeting task — prepare a 3-point agenda to keep it under 30 min.' });
  if (/\b(learn|study|read|course|tutorial|practice)\b/i.test(f)) sg.push({ icon: 'fa-brain', text: 'Learning task — use Pomodoro (25 min focus / 5 min break) for retention.' });
  if (/\b(write|draft|document|report|email|proposal)\b/i.test(f)) sg.push({ icon: 'fa-pen-fancy', text: 'Writing task — outline first, then write without editing, revise separately.' });
  if (/\b(bug|fix|error|issue|crash|broken)\b/i.test(f)) sg.push({ icon: 'fa-bug', text: 'Debug task — reproduce, isolate root cause, fix, verify, prevent recurrence.' });
  if (/\b(urgent|asap|critical)\b/.test(f) && task.priority !== 'high') sg.push({ icon: 'fa-triangle-exclamation', text: `Urgency detected but priority is "${task.priority}" — consider upgrading.` });
  if (w.length < 5) sg.push({ icon: 'fa-magnifying-glass', text: 'Too vague — specify "what exactly", "by when", and what "done" looks like.' });
  if (!sg.length) sg.push({ icon: 'fa-lightbulb', text: 'Well-defined task! Add a time estimate and link relevant resources.' });
  let sc = 65; sc += w.length > 5 ? 10 : -5; sc += task.desc ? 10 : -10; sc -= (f.match(/\b(and|or|also)\b/g) || []).length * 8;
  return { complexity: cx, level: lv, color: cl, time: tm, suggestions: sg, score: Math.max(0, Math.min(100, Math.round(sc))), subtasks: [], source: 'local' };
}

async function aiReviewGemini(task) {
  const apiKey = GEMINI_API_KEY;
  if (!apiKey) return null;
  try {
    const prompt = `You are a productivity coach AI. Analyze the following task and return ONLY valid JSON (no markdown, no backticks).

Task title: "${task.title}"
Task description: "${task.desc || 'No description'}"
Priority: ${task.priority || 'medium'}
Category: ${task.category || 'Inbox'}

Return JSON with this exact structure:
{
  "complexity": <number 0-100>,
  "level": "<Simple|Moderate|Complex|Highly Complex>",
  "color": "<low|medium|high>",
  "time": "<estimated time string like '30-60 min'>",
  "score": <number 0-100 for task quality/clarity>,
  "suggestions": [{"icon": "fa-lightbulb", "text": "<tip>"}],
  "subtasks": ["<actionable step 1>", "<actionable step 2>", "<actionable step 3>"]
}`;
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.7, maxOutputTokens: 1024 } })
    });
    if (!r.ok) { console.error('[Gemini] API error:', r.status); return null; }
    const d = await r.json();
    const raw = d.candidates?.[0]?.content?.parts?.[0]?.text || '';
    // Extract JSON from response (handle markdown code blocks)
    const jsonMatch = raw.match(/```json\s*([\s\S]*?)```/) || raw.match(/```\s*([\s\S]*?)```/) || [null, raw];
    const parsed = JSON.parse(jsonMatch[1].trim());
    parsed.source = 'gemini';
    if (!Array.isArray(parsed.suggestions)) parsed.suggestions = [{ icon: 'fa-lightbulb', text: 'AI analysis complete.' }];
    if (!Array.isArray(parsed.subtasks)) parsed.subtasks = [];
    return parsed;
  } catch (e) { console.error('[Gemini] Parse error:', e.message); return null; }
}

async function aiReview(task) {
  const gemini = await aiReviewGemini(task);
  if (gemini) return gemini;
  return aiReviewLocal(task);
}

function calcStats() {
  const tasks = rT(); const streaks = calcStreaks();
  const total = tasks.length, done = tasks.filter(t => t.completed).length;
  const rate = total ? Math.round((done / total) * 100) : 0;
  const dates = [...new Set(tasks.map(t => t.created ? t.created.split('T')[0] : null).filter(Boolean))];
  const da = Math.max(dates.length, 1), daily = total / da;
  const pct = (u, a, s) => Math.min(99, Math.max(1, Math.round(50 + ((u - a) / s) * 17)));
  const pD = pct(daily, 2.8, 1.5), pR = pct(rate, 62, 15), pS = pct(streaks.current, 2.1, 2), pB = pct(streaks.best, 5.3, 4);
  return { total, done, active: total - done, rate, daysActive: da, dailyRate: daily.toFixed(1), streaks, percentiles: { daily: pD, rate: pR, streak: pS, best: pB, overall: Math.round((pD + pR + pS + pB) / 4) } };
}

function genV() { return crypto.randomBytes(32).toString('base64url'); }
function genC(v) { return crypto.createHash('sha256').update(v).digest('base64url'); }

const Q = [
  { text: "The secret of getting ahead is getting started.", author: "Mark Twain" },
  { text: "Focus on being productive instead of busy.", author: "Tim Ferriss" },
  { text: "You don't have to see the whole staircase, just take the first step.", author: "Martin Luther King Jr." },
  { text: "The way to get started is to quit talking and begin doing.", author: "Walt Disney" },
  { text: "Your future is created by what you do today, not tomorrow.", author: "Robert Kiyosaki" },
  { text: "Do the hard jobs first. The easy jobs will take care of themselves.", author: "Dale Carnegie" },
  { text: "The only way to do great work is to love what you do.", author: "Steve Jobs" },
  { text: "Success is the sum of small efforts repeated day in and day out.", author: "Robert Collier" },
  { text: "Discipline is the bridge between goals and accomplishment.", author: "Jim Rohn" },
  { text: "It always seems impossible until it's done.", author: "Nelson Mandela" },
  { text: "Start where you are. Use what you have. Do what you can.", author: "Arthur Ashe" }
];

app.get('/api/system', (req, res) => {
  const c = os.cpus(), tot = os.totalmem() / (1024 ** 3), free = os.freemem() / (1024 ** 3), used = tot - free;
  res.json({ cpuModel: c[0]?.model || 'Unknown', cores: c.length, speed: c[0]?.speed || 0, platform: os.platform(), arch: os.arch(), hostname: os.hostname(), totalMemory: tot.toFixed(1), usedMemory: used.toFixed(1), memoryPercent: ((used / tot) * 100).toFixed(1), uptime: `${Math.floor(os.uptime() / 3600)}h ${Math.floor((os.uptime() % 3600) / 60)}m`, nodeVersion: process.version });
});

app.get('/api/quote', (req, res) => res.json(Q[Math.floor(Math.random() * Q.length)]));

app.get('/api/tasks', (req, res) => res.json(rT()));
app.post('/api/tasks', (req, res) => { const { title, desc, priority, category } = req.body; if (!title || !title.trim()) return res.status(400).json({ error: 'Title required' }); const t = rT(); const cats = ['Inbox','Work','Personal','Health','Learning','Code']; const n = { id: Date.now() + Math.floor(Math.random() * 1000), title: title.trim(), desc: (desc || '').trim(), priority: ['low', 'medium', 'high'].includes(priority) ? priority : 'medium', category: cats.includes(category) ? category : 'Inbox', completed: false, created: new Date().toISOString() }; t.unshift(n); wT(t); res.status(201).json(n); });
app.patch('/api/tasks/:id/toggle', (req, res) => { const t = rT(), x = t.find(t => t.id === parseInt(req.params.id)); if (!x) return res.status(404).json({ error: 'Not found' }); x.completed = !x.completed; wT(t); if (x.completed) recStreak(); else remStreak(); res.json(x); });
app.put('/api/tasks/:id', (req, res) => { const t = rT(), i = t.findIndex(t => t.id === parseInt(req.params.id)); if (i === -1) return res.status(404).json({ error: 'Not found' }); const { title, desc, priority, category } = req.body; if (title !== undefined) t[i].title = title.trim(); if (desc !== undefined) t[i].desc = desc.trim(); if (priority !== undefined && ['low', 'medium', 'high'].includes(priority)) t[i].priority = priority; const cats = ['Inbox','Work','Personal','Health','Learning','Code']; if (category !== undefined && cats.includes(category)) t[i].category = category; wT(t); res.json(t[i]); });
app.delete('/api/tasks/:id', (req, res) => { let t = rT(); const b = t.length; t = t.filter(t => t.id !== parseInt(req.params.id)); if (t.length === b) return res.status(404).json({ error: 'Not found' }); wT(t); remStreak(); res.json({ success: true }); });
app.delete('/api/tasks/completed', (req, res) => { wT(rT().filter(t => !t.completed)); remStreak(); res.json({ success: true }); });
app.post('/api/tasks/:id/review', async (req, res) => {
  const t = rT();
  const x = t.find(t => t.id === parseInt(req.params.id));
  if (!x) return res.status(404).json({ error: 'Not found' });
  if (x.aiReview) {
    // Return cached review, merging subtasks completion status
    const review = { ...x.aiReview };
    review.subtasksState = x.subtasks || [];
    return res.json(review);
  }
  const d = await aiReview(x);
  if (d) {
    x.aiReview = d;
    x.subtasks = (d.subtasks || []).map(text => ({ text, completed: false }));
    wT(t);
  }
  const review = { ...d };
  review.subtasksState = x.subtasks || [];
  res.json(review);
});

app.patch('/api/tasks/:id/subtask/:subIdx/toggle', (req, res) => {
  const t = rT();
  const x = t.find(t => t.id === parseInt(req.params.id));
  if (!x) return res.status(404).json({ error: 'Not found' });
  if (!x.subtasks || !x.subtasks[parseInt(req.params.subIdx)]) return res.status(404).json({ error: 'Subtask not found' });
  const subIdx = parseInt(req.params.subIdx);
  x.subtasks[subIdx].completed = !x.subtasks[subIdx].completed;
  wT(t);
  res.json(x);
});
app.get('/api/streaks', (req, res) => res.json(calcStreaks()));
app.get('/api/stats', (req, res) => res.json(calcStats()));
app.get('/api/pomodoro', (req, res) => res.json(rP()));
app.post('/api/pomodoro/settings', (req, res) => {
  const p = rP();
  const { work, short, long, autoStart } = req.body;
  if (work !== undefined) p.settings.work = parseInt(work);
  if (short !== undefined) p.settings.short = parseInt(short);
  if (long !== undefined) p.settings.long = parseInt(long);
  if (autoStart !== undefined) p.settings.autoStart = !!autoStart;
  wP(p);
  res.json(p.settings);
});
app.post('/api/pomodoro/complete', (req, res) => {
  const p = rP();
  const session = { date: new Date().toISOString(), type: req.body.type || 'work', duration: req.body.duration || 25 };
  p.history.push(session);
  wP(p);
  if (session.type === 'work') recStreak();
  res.json({ success: true, stats: { totalSessions: p.history.length, today: p.history.filter(h => h.date.startsWith(today())).length } });
});

let activeTimer = {
  duration: 1500,
  timeLeft: 1500,
  mode: 'work',
  isRunning: false,
  endTime: null
};

app.get('/api/pomodoro/timer', (req, res) => {
  if (activeTimer.isRunning) {
    const diff = Math.max(0, Math.round((activeTimer.endTime - Date.now()) / 1000));
    activeTimer.timeLeft = diff;
    if (diff === 0) {
      activeTimer.isRunning = false;
    }
  }
  res.json(activeTimer);
});

app.post('/api/pomodoro/timer/control', (req, res) => {
  const { action, duration, mode } = req.body;
  if (action === 'start') {
    activeTimer.isRunning = true;
    if (mode) activeTimer.mode = mode;
    if (duration !== undefined) {
      activeTimer.duration = duration;
      activeTimer.timeLeft = duration;
    }
    activeTimer.endTime = Date.now() + activeTimer.timeLeft * 1000;
  } else if (action === 'pause') {
    if (activeTimer.isRunning) {
      activeTimer.isRunning = false;
      activeTimer.timeLeft = Math.max(0, Math.round((activeTimer.endTime - Date.now()) / 1000));
    }
  } else if (action === 'reset') {
    activeTimer.isRunning = false;
    if (mode) activeTimer.mode = mode;
    if (duration !== undefined) activeTimer.duration = duration;
    activeTimer.timeLeft = duration !== undefined ? duration : activeTimer.duration;
  }
  res.json(activeTimer);
});

// Google
app.post('/api/google/setup', (req, res) => {
  const clientId = req.body.clientId || GOOGLE_CLIENT_ID;
  if (!clientId) return res.status(400).json({ error: 'Google Client ID not configured' });
  const v = genV(), c = genC(v); const u = rU(); u.clientId = clientId; u.codeVerifier = v; wU(u);
  const p = new URLSearchParams({ response_type: 'code', client_id: clientId, redirect_uri: `http://localhost:${PORT}/google/callback`, scope: 'openid email profile https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/calendar.readonly', code_challenge_method: 'S256', code_challenge: c, access_type: 'offline', prompt: 'select_account' });
  res.json({ url: `https://accounts.google.com/o/oauth2/v2/auth?${p.toString()}` });
});

app.get('/google/callback', async (req, res) => {
  const code = req.query.code; if (!code) return res.send('Error. Close this tab.');
  const u = rU();
  try {
    const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: `http://localhost:${PORT}/google/callback`, client_id: u.clientId || GOOGLE_CLIENT_ID, client_secret: GOOGLE_CLIENT_SECRET, code_verifier: u.codeVerifier }) });
    if (!r.ok) return res.send('Auth failed. Close this tab.');
    const d = await r.json();
    const p = await (await fetch('https://www.googleapis.com/oauth2/v2/userinfo', { headers: { Authorization: `Bearer ${d.access_token}` } })).json();
    u.loggedIn = true; u.name = p.name; u.email = p.email; u.picture = p.picture; u.accessToken = d.access_token; u.refreshToken = d.refresh_token; u.expiresAt = Date.now() + d.expires_in * 1000; wU(u);
    res.send(`<html><body style="background:#0A0A0E;color:#F0F0F5;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;text-align:center"><div><div style="font-size:48px;margin-bottom:16px">✓</div><h2 style="color:#3ECE7E">Welcome, ${p.given_name || p.name}!</h2><p style="color:#9090A8;margin-top:8px">Close this tab.</p></div></body></html>`);
  } catch (e) { res.send(`Error: ${e.message}`); }
});

app.get('/api/google/profile', async (req, res) => {
  const u = rU(); if (!u.loggedIn) return res.json({ loggedIn: false });
  if (Date.now() >= u.expiresAt && u.refreshToken) {
    try { const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: u.refreshToken, client_id: u.clientId || GOOGLE_CLIENT_ID, client_secret: GOOGLE_CLIENT_SECRET }) }); if (r.ok) { const d = await r.json(); u.accessToken = d.access_token; u.expiresAt = Date.now() + d.expires_in * 1000; wU(u); } else { u.loggedIn = false; wU(u); return res.json({ loggedIn: false }); } } catch { u.loggedIn = false; wU(u); return res.json({ loggedIn: false }); }
  }
  res.json({ loggedIn: true, name: u.name, email: u.email, picture: u.picture });
});

app.delete('/api/google/logout', (req, res) => { wU({ loggedIn: false }); res.json({ success: true }); });

app.get('/api/google/youtube/search', async (req, res) => {
  const u = rU();
  if (!u.loggedIn) return res.json({ error: 'not_logged_in' });
  let tk = u.accessToken;
  if (Date.now() >= u.expiresAt && u.refreshToken) {
    try {
      const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: u.refreshToken, client_id: u.clientId || GOOGLE_CLIENT_ID, client_secret: GOOGLE_CLIENT_SECRET }) });
      if (r.ok) { const d = await r.json(); u.accessToken = d.access_token; u.expiresAt = Date.now() + d.expires_in * 1000; wU(u); tk = d.access_token; }
      else { u.loggedIn = false; wU(u); return res.json({ error: 'token_expired', needsReauth: true }); }
    } catch { return res.json({ error: 'refresh_failed' }); }
  }
  const q = req.query.q || 'lofi music focus';
  try {
    const r = await fetch(`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoCategoryId=10&q=${encodeURIComponent(q)}&maxResults=8`, { headers: { Authorization: `Bearer ${tk}` } });
    if (!r.ok) { const err = await r.json(); return res.json({ error: err.error?.message || 'YouTube API error', needsReauth: true }); }
    const data = await r.json();
    res.json({ items: (data.items || []).filter(i => i.id?.videoId).map(i => ({ id: i.id.videoId, title: i.snippet.title, channel: i.snippet.channelTitle, thumbnail: i.snippet.thumbnails?.default?.url || '' })) });
  } catch (e) { res.json({ error: e.message }); }
});

app.get('/api/google/calendar', async (req, res) => {
  const u = rU();
  if (!u.loggedIn) return res.json({ error: 'not_logged_in' });
  let tk = u.accessToken;
  if (Date.now() >= u.expiresAt && u.refreshToken) {
    try {
      const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: u.refreshToken, client_id: u.clientId || GOOGLE_CLIENT_ID, client_secret: GOOGLE_CLIENT_SECRET }) });
      if (r.ok) { const d = await r.json(); u.accessToken = d.access_token; u.expiresAt = Date.now() + d.expires_in * 1000; wU(u); tk = d.access_token; }
      else { u.loggedIn = false; wU(u); return res.json({ error: 'token_expired', needsReauth: true }); }
    } catch { return res.json({ error: 'refresh_failed' }); }
  }
  try {
    const timeMin = new Date().toISOString();
    const r = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${timeMin}&maxResults=10&singleEvents=true&orderBy=startTime`, { headers: { Authorization: `Bearer ${tk}` } });
    if (!r.ok) { const err = await r.json(); return res.json({ error: err.error?.message || 'Google Calendar API error', needsReauth: true }); }
    const data = await r.json();
    res.json({ items: (data.items || []).map(i => ({ id: i.id, summary: i.summary || 'No Title', start: i.start?.dateTime || i.start?.date, end: i.end?.dateTime || i.end?.date, link: i.htmlLink })) });
  } catch (e) { res.json({ error: e.message }); }
});

// Spotify
app.post('/api/spotify/setup', (req, res) => {
  const clientId = req.body.clientId || SPOTIFY_CLIENT_ID;
  if (!clientId) return res.status(400).json({ error: 'Spotify Client ID required. Add SPOTIFY_CLIENT_ID to .env or enter it manually.' });
  const v = genV(), c = genC(v); const s = rSp(); s.clientId = clientId; s.codeVerifier = v; s.connected = false; wSp(s);
  const p = new URLSearchParams({ response_type: 'code', client_id: clientId, redirect_uri: `http://127.0.0.1:${PORT}/spotify/callback`, scope: 'streaming user-read-email user-read-private user-modify-playback-state user-read-currently-playing user-read-playback-state user-read-recently-played', code_challenge_method: 'S256', code_challenge: c });
  res.json({ url: `https://accounts.spotify.com/authorize?${p.toString()}` });
});

app.get('/api/spotify/config', (req, res) => {
  res.json({ hasEnvConfig: !!SPOTIFY_CLIENT_ID });
});


app.get('/spotify/callback', async (req, res) => {
  const { code, error, error_description } = req.query;
  const redirectUri = `http://127.0.0.1:${PORT}/spotify/callback`;
  const errPage = (title, detail, hint = '') =>
    res.send(`<html><body style="background:#0A0A0E;color:#F0F0F5;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;text-align:center;margin:0"><div style="max-width:480px;padding:24px"><div style="font-size:52px;margin-bottom:16px">✗</div><h2 style="color:#FF5555;margin-bottom:12px">${title}</h2><p style="color:#9090A8;margin-bottom:${hint ? 14 : 0}px;word-break:break-word;line-height:1.5">${detail}</p>${hint ? `<div style="background:#141418;border:1px solid #222;border-radius:8px;padding:12px 14px;text-align:left;font-size:11px;color:#666;line-height:1.6">${hint}</div>` : ''}<p style="margin-top:24px;font-size:11px;color:#444">Close this tab and try again from the app.</p></div></body></html>`);

  // Spotify sent back an error (e.g. redirect URI not registered, user denied)
  if (error) {
    console.error(`[Spotify OAuth] Error: ${error}${error_description ? ' — ' + error_description : ''}`);
    const hint = error !== 'access_denied'
      ? `<b>Most common fix:</b><br>Go to <u>developer.spotify.com/dashboard</u> → your app → Edit Settings → Redirect URIs and add:<br><br><code>${redirectUri}</code><br><br>Then Save and try again.`
      : '';
    return errPage('Spotify Auth Error', `<b>${error}</b>${error_description ? '<br><small style="color:#666">' + error_description + '</small>' : ''}`, hint);
  }

  if (!code) {
    console.error('[Spotify Callback] No code received');
    return errPage('No Code Received', 'Spotify did not send an authorization code.');
  }

  const s = rSp();
  if (!s.clientId || !s.codeVerifier) {
    console.error('[Spotify Callback] Session data missing — clientId:', !!s.clientId, 'codeVerifier:', !!s.codeVerifier);
    return errPage('Session Expired', 'The connection session expired. Click "Connect with Spotify" again in the app.');
  }

  try {
    console.log(`[Spotify] Exchanging code for token with clientId: ${s.clientId.slice(0, 8)}...`);
    const r = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirectUri, client_id: s.clientId, code_verifier: s.codeVerifier })
    });
    if (!r.ok) {
      const ed = await r.json().catch(() => ({}));
      console.error('[Spotify Token Exchange Failed]', r.status, JSON.stringify(ed));
      return errPage(
        `Token Exchange Failed (${r.status})`,
        `${ed.error_description || ed.error || 'Unknown error'}`,
        `<b>Redirect URI used:</b><br><code>${redirectUri}</code><br><br>Make sure this exact URI is added to your Spotify app's Redirect URIs list at <u>developer.spotify.com/dashboard</u>.`
      );
    }
    const d = await r.json();
    s.accessToken = d.access_token; s.refreshToken = d.refresh_token; s.expiresAt = Date.now() + d.expires_in * 1000; s.connected = true; wSp(s);
    console.log('[Spotify] Connected successfully!');
    res.send('<html><body style="background:#0A0A0E;color:#F0F0F5;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;text-align:center;margin:0"><div><div style="font-size:52px;margin-bottom:16px">✓</div><h2 style="color:#3ECE7E">Spotify Connected!</h2><p style="color:#9090A8;margin-top:10px">Return to the app — it will update automatically.</p><p style="margin-top:20px;font-size:11px;color:#444">You can close this tab.</p></div></body></html>');
  } catch (e) {
    console.error('[Spotify Callback Error]', e.message);
    res.send(`<html><body style="background:#0A0A0E;color:#F0F0F5;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;text-align:center;margin:0"><div><h2 style="color:#FF5555">Connection Error</h2><p style="color:#9090A8;margin-top:8px">${e.message}</p></div></body></html>`);
  }
});


app.get('/api/spotify/now-playing', async (req, res) => {
  const s = rSp(); if (!s.connected) return res.json({ connected: false });
  let tk = s.accessToken;
  if (Date.now() >= s.expiresAt && s.refreshToken) {
    try { const r = await fetch('https://accounts.spotify.com/api/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: s.refreshToken, client_id: s.clientId }) }); if (!r.ok) { s.connected = false; wSp(s); return res.json({ connected: false }); } const d = await r.json(); s.accessToken = d.access_token; s.expiresAt = Date.now() + d.expires_in * 1000; wSp(s); tk = d.access_token; } catch { return res.json({ connected: false }); }
  }
  try {
    const r = await fetch('https://api.spotify.com/v1/me/player/currently-playing', { headers: { Authorization: `Bearer ${tk}` } });
    if (r.status === 204 || !r.ok) {
      const rc = await fetch('https://api.spotify.com/v1/me/player/recently-played?limit=1', { headers: { Authorization: `Bearer ${tk}` } });
      if (rc.ok) { const d = await rc.json(); if (d.items?.[0]) { const t = d.items[0].track; return res.json({ connected: true, playing: false, track: { name: t.name, artists: t.artists.map(a => a.name).join(', '), album: t.album.name, image: t.album.images[0]?.url || '', url: t.external_urls?.spotify || '', uri: t.uri } }); } }
      return res.json({ connected: true, playing: false, track: null });
    }
    const d = await r.json(); const t = d.item;
    return res.json({ connected: true, playing: d.is_playing, track: { name: t.name, artists: t.artists.map(a => a.name).join(', '), album: t.album.name, image: t.album.images[0]?.url || '', url: t.external_urls?.spotify || '', uri: t.uri }, progress: d.progress_ms || 0, duration: t.duration_ms || 1, device_id: d.device?.id });
  } catch { return res.json({ connected: false }); }
});

app.get('/api/spotify/token', async (req, res) => {
  const s = rSp();
  if (!s.connected) return res.status(401).json({ error: 'not_connected' });
  let tk = s.accessToken;
  if (Date.now() >= s.expiresAt && s.refreshToken) {
    try {
      const r = await fetch('https://accounts.spotify.com/api/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: s.refreshToken, client_id: s.clientId }) });
      if (r.ok) {
        const d = await r.json();
        s.accessToken = d.access_token;
        s.expiresAt = Date.now() + d.expires_in * 1000;
        wSp(s);
        tk = d.access_token;
      } else {
        return res.status(401).json({ error: 'refresh_failed' });
      }
    } catch {
      return res.status(500).json({ error: 'refresh_error' });
    }
  }
  res.json({ token: tk });
});

app.get('/api/spotify/search', async (req, res) => {
  const q = req.query.q; if (!q) return res.json({ items: [] });
  const s = rSp(); if (!s.connected) return res.status(401).json({ error: 'not_connected' });
  try {
    const r = await fetch(`https://api.spotify.com/v1/search?q=${encodeURIComponent(q)}&type=track&limit=6`, { headers: { Authorization: `Bearer ${s.accessToken}` } });
    if (!r.ok) return res.json({ items: [] });
    const d = await r.json();
    res.json({ items: (d.tracks?.items || []).map(t => ({ id: t.id, name: t.name, artists: t.artists.map(a => a.name).join(', '), image: t.album.images[2]?.url || t.album.images[0]?.url || '', uri: t.uri })) });
  } catch { res.json({ items: [] }); }
});

app.post('/api/spotify/play', async (req, res) => {
  const { uri, device_id } = req.body;
  const s = rSp(); if (!s.connected) return res.status(401).json({ error: 'not_connected' });
  try {
    const u = device_id ? `https://api.spotify.com/v1/me/player/play?device_id=${device_id}` : 'https://api.spotify.com/v1/me/player/play';
    const r = await fetch(u, { method: 'PUT', headers: { Authorization: `Bearer ${s.accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ uris: [uri] }) });
    if (!r.ok) {
      const e = await r.json().catch(() => ({}));
      return res.status(r.status).json({ error: e.error?.message || 'failed' });
    }
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Helper: get a valid Spotify access token, refreshing if needed
async function getSpotToken() {
  const s = rSp();
  if (!s.connected) return null;
  if (Date.now() >= s.expiresAt && s.refreshToken) {
    try {
      const r = await fetch('https://accounts.spotify.com/api/token', {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: s.refreshToken, client_id: s.clientId })
      });
      if (!r.ok) { s.connected = false; wSp(s); return null; }
      const d = await r.json();
      s.accessToken = d.access_token;
      s.expiresAt = Date.now() + d.expires_in * 1000;
      wSp(s);
    } catch { return null; }
  }
  return s.accessToken;
}

// Get available Spotify Connect devices
app.get('/api/spotify/devices', async (req, res) => {
  const tk = await getSpotToken();
  if (!tk) return res.status(401).json({ error: 'not_connected' });
  try {
    const r = await fetch('https://api.spotify.com/v1/me/player/devices', { headers: { Authorization: `Bearer ${tk}` } });
    if (!r.ok) return res.json({ devices: [] });
    const d = await r.json();
    res.json({ devices: (d.devices || []).map(dev => ({ id: dev.id, name: dev.name, type: dev.type, is_active: dev.is_active, volume_percent: dev.volume_percent })) });
  } catch { res.json({ devices: [] }); }
});

// Transfer playback to a specific device
app.put('/api/spotify/transfer', async (req, res) => {
  const { device_id, play } = req.body;
  const tk = await getSpotToken();
  if (!tk) return res.status(401).json({ error: 'not_connected' });
  try {
    const r = await fetch('https://api.spotify.com/v1/me/player', {
      method: 'PUT', headers: { Authorization: `Bearer ${tk}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ device_ids: [device_id], play: play !== false })
    });
    if (!r.ok && r.status !== 204) { const e = await r.json().catch(() => ({})); return res.status(r.status).json({ error: e.error?.message || 'Transfer failed' }); }
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Global pause
app.put('/api/spotify/pause', async (req, res) => {
  const tk = await getSpotToken();
  if (!tk) return res.status(401).json({ error: 'not_connected' });
  try {
    const r = await fetch('https://api.spotify.com/v1/me/player/pause', { method: 'PUT', headers: { Authorization: `Bearer ${tk}` } });
    if (!r.ok && r.status !== 204) { const e = await r.json().catch(() => ({})); return res.status(r.status).json({ error: e.error?.message || 'Pause failed' }); }
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Global resume
app.put('/api/spotify/resume', async (req, res) => {
  const tk = await getSpotToken();
  if (!tk) return res.status(401).json({ error: 'not_connected' });
  try {
    const r = await fetch('https://api.spotify.com/v1/me/player/play', { method: 'PUT', headers: { Authorization: `Bearer ${tk}` } });
    if (!r.ok && r.status !== 204) { const e = await r.json().catch(() => ({})); return res.status(r.status).json({ error: e.error?.message || 'Resume failed' }); }
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Global next track
app.post('/api/spotify/next', async (req, res) => {
  const tk = await getSpotToken();
  if (!tk) return res.status(401).json({ error: 'not_connected' });
  try {
    const r = await fetch('https://api.spotify.com/v1/me/player/next', { method: 'POST', headers: { Authorization: `Bearer ${tk}` } });
    if (!r.ok && r.status !== 204) { const e = await r.json().catch(() => ({})); return res.status(r.status).json({ error: e.error?.message || 'Next failed' }); }
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Global previous track
app.post('/api/spotify/previous', async (req, res) => {
  const tk = await getSpotToken();
  if (!tk) return res.status(401).json({ error: 'not_connected' });
  try {
    const r = await fetch('https://api.spotify.com/v1/me/player/previous', { method: 'POST', headers: { Authorization: `Bearer ${tk}` } });
    if (!r.ok && r.status !== 204) { const e = await r.json().catch(() => ({})); return res.status(r.status).json({ error: e.error?.message || 'Previous failed' }); }
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// Global volume control
app.put('/api/spotify/volume', async (req, res) => {
  const { volume_percent } = req.body;
  const vol = Math.max(0, Math.min(100, Math.round(volume_percent)));
  const tk = await getSpotToken();
  if (!tk) return res.status(401).json({ error: 'not_connected' });
  try {
    const r = await fetch(`https://api.spotify.com/v1/me/player/volume?volume_percent=${vol}`, { method: 'PUT', headers: { Authorization: `Bearer ${tk}` } });
    if (!r.ok && r.status !== 204) { const e = await r.json().catch(() => ({})); return res.status(r.status).json({ error: e.error?.message || 'Volume failed' }); }
    res.json({ success: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/spotify/status', (req, res) => { const s = rSp(); res.json({ connected: !!s.connected, hasClientId: !!s.clientId, hasEnvConfig: !!SPOTIFY_CLIENT_ID }); });
app.delete('/api/spotify/disconnect', (req, res) => { wSp({ connected: false }); res.json({ success: true }); });

  return new Promise((resolve, reject) => {
    const server = app.listen(PORT, () => {
      console.log(`\n  Taskflow at http://localhost:${PORT}\n`);
      resolve(server);
    });
    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        console.error(`Port ${PORT} is already in use.`);
      }
      reject(err);
    });
  });
} // end startServer

module.exports = startServer;

// Allow standalone usage: `node server.js`
if (require.main === module) {
  startServer().catch(err => {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  });
}