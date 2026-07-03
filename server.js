const express = require('express');
const fs = require('fs');
const path = require('path');
const os = require('os');

const app = express();
const PORT = process.env.PORT || 3456;
const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'tasks.json');

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.get('/widget', (req, res) => res.sendFile(path.join(__dirname, 'public', 'widget.html')));
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

function readTasks() { try { return fs.existsSync(DATA_FILE) ? JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')) : []; } catch { return []; } }
function writeTasks(t) { fs.writeFileSync(DATA_FILE, JSON.stringify(t, null, 2), 'utf8'); }

const QUOTES = [
    { text: "The secret of getting ahead is getting started.", author: "Mark Twain" },
    { text: "Focus on being productive instead of busy.", author: "Tim Ferriss" },
    { text: "You don't have to see the whole staircase, just take the first step.", author: "Martin Luther King Jr." },
    { text: "Amateurs sit and wait for inspiration, the rest of us just get up and go to work.", author: "Stephen King" },
    { text: "The way to get started is to quit talking and begin doing.", author: "Walt Disney" },
    { text: "Your future is created by what you do today, not tomorrow.", author: "Robert Kiyosaki" },
    { text: "Do the hard jobs first. The easy jobs will take care of themselves.", author: "Dale Carnegie" },
    { text: "Action is the foundational key to all success.", author: "Pablo Picasso" },
    { text: "The only way to do great work is to love what you do.", author: "Steve Jobs" },
    { text: "Success is the sum of small efforts repeated day in and day out.", author: "Robert Collier" },
    { text: "Don't watch the clock; do what it does. Keep going.", author: "Sam Levenson" },
    { text: "Discipline is the bridge between goals and accomplishment.", author: "Jim Rohn" },
    { text: "It always seems impossible until it's done.", author: "Nelson Mandela" },
    { text: "Start where you are. Use what you have. Do what you can.", author: "Arthur Ashe" },
    { text: "What you do today can improve all your tomorrows.", author: "Ralph Marston" }
];

app.get('/api/system', (req, res) => {
    const c = os.cpus(), tot = os.totalmem() / (1024 ** 3), free = os.freemem() / (1024 ** 3), used = tot - free;
    const h = Math.floor(os.uptime() / 3600), m = Math.floor((os.uptime() % 3600) / 60);
    res.json({ cpuModel: c[0]?.model || 'Unknown', cores: c.length, speed: c[0]?.speed || 0, platform: os.platform(), arch: os.arch(), hostname: os.hostname(), totalMemory: tot.toFixed(1), usedMemory: used.toFixed(1), memoryPercent: ((used / tot) * 100).toFixed(1), uptime: `${h}h ${m}m`, nodeVersion: process.version, loadAvg: os.loadavg().map(l => l.toFixed(2)) });
});

app.get('/api/quote', (req, res) => res.json(QUOTES[Math.floor(Math.random() * QUOTES.length)]));
app.get('/api/tasks', (req, res) => res.json(readTasks()));

app.post('/api/tasks', (req, res) => {
    const { title, desc, priority } = req.body;
    if (!title || !title.trim()) return res.status(400).json({ error: 'Title required' });
    const tasks = readTasks();
    const t = { id: Date.now() + Math.floor(Math.random() * 1000), title: title.trim(), desc: (desc || '').trim(), priority: ['low', 'medium', 'high'].includes(priority) ? priority : 'medium', completed: false, created: new Date().toISOString() };
    tasks.unshift(t); writeTasks(tasks); res.status(201).json(t);
});

app.patch('/api/tasks/:id/toggle', (req, res) => {
    const tasks = readTasks(), t = tasks.find(t => t.id === parseInt(req.params.id));
    if (!t) return res.status(404).json({ error: 'Not found' });
    t.completed = !t.completed; writeTasks(tasks); res.json(t);
});

app.put('/api/tasks/:id', (req, res) => {
    const tasks = readTasks(), i = tasks.findIndex(t => t.id === parseInt(req.params.id));
    if (i === -1) return res.status(404).json({ error: 'Not found' });
    const { title, desc, priority } = req.body;
    if (title !== undefined) tasks[i].title = title.trim();
    if (desc !== undefined) tasks[i].desc = desc.trim();
    if (priority !== undefined && ['low', 'medium', 'high'].includes(priority)) tasks[i].priority = priority;
    writeTasks(tasks); res.json(tasks[i]);
});

app.delete('/api/tasks/:id', (req, res) => {
    let tasks = readTasks(); const b = tasks.length;
    tasks = tasks.filter(t => t.id !== parseInt(req.params.id));
    if (tasks.length === b) return res.status(404).json({ error: 'Not found' });
    writeTasks(tasks); res.json({ success: true });
});

app.delete('/api/tasks/completed', (req, res) => { writeTasks(readTasks().filter(t => !t.completed)); res.json({ success: true }); });

app.listen(PORT, () => console.log(`\n  Taskflow running at http://localhost:${PORT}\n  Widget at http://localhost:${PORT}/widget\n`));