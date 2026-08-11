// Simple shared-secret auth for the Zapier webhook.
// Set API_KEY in the environment; requests must send it as:
//   Authorization: Bearer <API_KEY>   (or)   X-Api-Key: <API_KEY>
function requireApiKey(req, res, next) {
  const apiKey = process.env.API_KEY;
  if (!apiKey) return next(); // no key configured -> auth disabled (dev mode)

  const header = req.get('authorization') || '';
  const bearer = header.startsWith('Bearer ') ? header.slice(7) : null;
  const provided = bearer || req.get('x-api-key');

  if (provided !== apiKey) {
    return res.status(401).json({ error: 'Unauthorized: missing or invalid API key' });
  }
  next();
}

module.exports = { requireApiKey };
