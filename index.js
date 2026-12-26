const express = require('express');
const speakeasy = require('speakeasy');

const app = express();
const PORT = process.env.PORT || 3000;

function normalizeSecret(raw) {
  return String(raw || '')
    .replace(/[\s-]+/g, '')
    .toUpperCase();
}

app.get('/', (req, res) => {
  res.type('html').send(`<!doctype html>
<html lang="bn">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>2FA / TOTP Code Generator</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      background: #0f172a;
      color: #e2e8f0;
      font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      padding: 20px;
    }
    .card {
      width: 100%;
      max-width: 460px;
      background: #1e293b;
      border: 1px solid #334155;
      border-radius: 14px;
      padding: 24px;
      box-shadow: 0 16px 40px rgba(0, 0, 0, 0.35);
    }
    h1 { margin: 0 0 6px; font-size: 20px; }
    p.sub { margin: 0 0 18px; color: #94a3b8; font-size: 13px; }
    input {
      width: 100%;
      padding: 12px 14px;
      border-radius: 10px;
      border: 1px solid #475569;
      background: #0f172a;
      color: #f8fafc;
      font-size: 14px;
      letter-spacing: 0.06em;
      outline: none;
    }
    input:focus { border-color: #0084ff; }
    .row { display: flex; gap: 10px; margin-top: 12px; }
    button {
      flex: 1;
      padding: 11px 14px;
      border: 0;
      border-radius: 10px;
      font-weight: 600;
      font-size: 14px;
      cursor: pointer;
    }
    .btn-primary { background: #0084ff; color: #fff; }
    .btn-secondary { background: #334155; color: #f1f5f9; flex: 0 0 auto; }
    .result {
      margin-top: 18px;
      padding: 16px;
      border-radius: 10px;
      background: #0f172a;
      border: 1px solid #334155;
      display: none;
    }
    .code {
      font-size: 32px;
      font-weight: 700;
      letter-spacing: 0.22em;
      color: #38bdf8;
      margin: 4px 0 8px;
    }
    .footer {
      margin-top: 16px;
      padding-top: 12px;
      border-top: 1px solid #334155;
      text-align: center;
      font-size: 12px;
      color: #94a3b8;
    }
    .meta { font-size: 12px; color: #94a3b8; }
    .error { margin-top: 12px; color: #fb7185; font-size: 13px; min-height: 18px; }
  </style>
</head>
<body>
  <div class="card">
    <h1>2FA / TOTP কোড জেনারেটর</h1>
    <p class="sub">Base32 Secret Key দিন এবং ৬ ডিজিটের কোড নিন</p>

    <input id="secret" type="text" placeholder="যেমন: JBSWY3DPEHPK3PXP" autocomplete="off" />
    <div class="row">
      <button class="btn-primary" id="genBtn" onclick="generateCode()">Get Code</button>
      <button class="btn-secondary" id="copyBtn" onclick="copyCode()" disabled>Copy</button>
    </div>

    <div class="error" id="error"></div>

    <div class="result" id="result">
      <div class="meta">বর্তমান কোড</div>
      <div class="code" id="code">------</div>
      <div class="meta" id="timer">পরবর্তী রিফ্রেশ: --s</div>
    </div>
    <div class="footer">ডিজাইন: নাইম হোসেন সাজ্জাদ</div>
  </div>
  </div>

  <script>
    let currentCode = '';
    let refreshTimer = null;

    async function fetchCode(secret) {
      const res = await fetch('/code/' + encodeURIComponent(secret));
      const data = await res.json();
      if (!res.ok || !data.code) {
        throw new Error(data.error || 'কোড তৈরি করা যায়নি');
      }
      return data;
    }

    function startCountdown(secret) {
      if (refreshTimer) clearInterval(refreshTimer);
      const tick = async () => {
        const nowSec = Math.floor(Date.now() / 1000);
        const remaining = 30 - (nowSec % 30);
        document.getElementById('timer').textContent = 'পরবর্তী রিফ্রেশ: ' + remaining + 's';
        if (remaining === 30) {
          try {
            const data = await fetchCode(secret);
            currentCode = data.code;
            document.getElementById('code').textContent = currentCode;
          } catch (_) {}
        }
      };
      tick();
      refreshTimer = setInterval(tick, 1000);
    }

    async function generateCode() {
      const raw = document.getElementById('secret').value;
      const cleaned = raw.replace(/[\\s-]+/g, '').toUpperCase();
      const errEl = document.getElementById('error');
      const resEl = document.getElementById('result');
      const copyBtn = document.getElementById('copyBtn');

      errEl.textContent = '';
      if (!cleaned) {
        errEl.textContent = 'আগে একটি Secret Key লিখুন।';
        return;
      }

      try {
        const data = await fetchCode(cleaned);
        currentCode = data.code;
        document.getElementById('code').textContent = currentCode;
        resEl.style.display = 'block';
        copyBtn.disabled = false;
        startCountdown(cleaned);
      } catch (err) {
        resEl.style.display = 'none';
        copyBtn.disabled = true;
        errEl.textContent = err.message;
      }
    }

    async function copyCode() {
      if (!currentCode) return;
      try {
        await navigator.clipboard.writeText(currentCode);
        const btn = document.getElementById('copyBtn');
        const old = btn.textContent;
        btn.textContent = 'Copied';
        setTimeout(() => { btn.textContent = old; }, 1200);
      } catch (_) {}
    }
  </script>
</body>
</html>`);
});

app.get('/code/:secret', (req, res) => {
  const secret = normalizeSecret(req.params.secret);
  if (!secret || !/^[A-Z2-7=]+$/.test(secret)) {
    return res.status(400).json({ error: 'Invalid Base32 secret' });
  }

  try {
    const token = speakeasy.totp({
      secret,
      encoding: 'base32',
      digits: 6,
      step: 30,
    });
    const remaining = 30 - (Math.floor(Date.now() / 1000) % 30);
    return res.json({ code: token, remaining });
  } catch (err) {
    return res.status(400).json({ error: 'Failed to generate TOTP code' });
  }
});

app.listen(PORT, () => {
  console.log(`Running on ${PORT}`);
});
