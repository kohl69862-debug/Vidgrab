const express = require('express');
const { spawn, execFile } = require('child_process');
const path = require('path');
const fs = require('fs');

// Optional YouTube cookies (Render Secret File at /etc/secrets/cookies.txt)
let COOKIE_ARGS = [];
try {
  if (fs.existsSync('/etc/secrets/cookies.txt')) {
    fs.copyFileSync('/etc/secrets/cookies.txt', '/tmp/cookies.txt');
    COOKIE_ARGS = ['--cookies', '/tmp/cookies.txt'];
    console.log('Cookies file loaded');
  }
} catch (e) { console.error('Cookies load failed', e.message); }

const app = express();
app.set('trust proxy', 1);
const pub = path.join(__dirname, 'public');
app.use(express.static(pub));
app.get('/', (req, res) => {
  const f = [path.join(pub, 'index.html'), path.join(__dirname, 'index.html')].find(p => fs.existsSync(p));
  if (f) return res.sendFile(f);
  res.status(500).send('index.html file not found. Please upload index.html to GitHub.');
});

// simple rate limit: 30 requests / minute / IP
const hits = new Map();
app.use('/api', (req, res, next) => {
  const now = Date.now();
  const arr = (hits.get(req.ip) || []).filter(t => now - t < 60000);
  arr.push(now);
  hits.set(req.ip, arr);
  if (arr.length > 30) return res.status(429).json({ error: 'Too many requests. Please wait a minute.' });
  next();
});
setInterval(() => hits.clear(), 10 * 60 * 1000);

const FORMATS = {
  best: { f: 'b[ext=mp4]/b', ext: 'mp4', type: 'video/mp4' },
  p720: { f: 'b[height<=720][ext=mp4]/b[height<=720]/b', ext: 'mp4', type: 'video/mp4' },
  p360: { f: 'b[height<=360][ext=mp4]/b[height<=360]/w[ext=mp4]/w', ext: 'mp4', type: 'video/mp4' },
  audio: { f: 'ba[ext=m4a]/ba', ext: 'm4a', type: 'audio/mp4' }
};

function validUrl(u) {
  try { const x = new URL(u); return x.protocol === 'http:' || x.protocol === 'https:'; }
  catch { return false; }
}

app.get('/api/info', (req, res) => {
  const url = String(req.query.url || '').trim();
  if (!validUrl(url)) return res.status(400).json({ error: 'Please paste a valid link.' });
  execFile('yt-dlp', [...COOKIE_ARGS, '--no-playlist', '--no-warnings', '-J', '--', url],
    { maxBuffer: 50 * 1024 * 1024, timeout: 60000 }, (err, stdout, stderr) => {
      if (err) {
        console.error('INFO ERROR:', String(stderr || err.message).slice(0, 600));
        const bot = /sign in|not a bot|cookies/i.test(String(stderr));
        return res.status(422).json({ error: bot ? 'This platform is blocking our server right now. Please try another link.' : 'Could not get this video. The link may be private, invalid or unsupported.' });
      }
      try {
        const d = JSON.parse(stdout);
        res.json({ title: d.title || 'video', thumbnail: d.thumbnail || '', duration: d.duration || 0, uploader: d.uploader || '' });
      } catch { res.status(500).json({ error: 'Something went wrong. Try again.' }); }
    });
});

app.get('/api/download', (req, res) => {
  const url = String(req.query.url || '').trim();
  const fmt = FORMATS[req.query.q] || FORMATS.best;
  if (!validUrl(url)) return res.status(400).send('Invalid link');
  const name = (String(req.query.name || 'video').replace(/[^\w\- ]+/g, '').trim().slice(0, 80) || 'video') + '.' + fmt.ext;
  const p = spawn('yt-dlp', [...COOKIE_ARGS, '--no-playlist', '--no-warnings', '-f', fmt.f, '-o', '-', '--', url]);
  let started = false;
  p.stdout.once('data', () => {
    started = true;
    res.setHeader('Content-Type', fmt.type);
    res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
  });
  p.stdout.pipe(res);
  p.on('close', code => { if (!started && !res.headersSent) res.status(500).send('Download failed'); });
  res.on('close', () => p.kill('SIGKILL'));
});

app.listen(process.env.PORT || 3000, () => console.log('Running on port ' + (process.env.PORT || 3000)));
