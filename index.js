const express = require('express');
const speakeasy = require('speakeasy');
const app = express();
const PORT = process.env.PORT || 3000;

app.get('/code/:secret', (req, res) => {
  const secret = (req.params.secret || '').replace(/\s+/g, '').toUpperCase();
  const token = speakeasy.totp({ secret, encoding: 'base32' });
  res.json({ secret, code: token });
});

app.listen(PORT, () => console.log(`Running on ${PORT}`));
