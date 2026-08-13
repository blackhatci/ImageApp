require('dotenv').config();
const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const { listTemplates, getTemplateConfig, TEMPLATES_DIR } = require('./templates');
const { renderTemplate } = require('./render');
const { requireApiKey } = require('./auth');
const { uploadBuffer } = require('./drive');

const app = express();
app.use(express.json({ limit: '5mb' }));

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

// Health check (no auth) - useful for uptime monitors / Zapier connection test
app.get('/health', (req, res) => res.json({ status: 'ok' }));

app.use(requireApiKey);

// List available templates and their field definitions.
// Useful for Zapier's dynamic field / dropdown lookups.
app.get('/api/templates', (req, res) => {
  const templates = listTemplates().map((id) => {
    const config = getTemplateConfig(id);
    return { id, name: config.name, width: config.width, height: config.height, fields: config.fields };
  });
  res.json({ templates });
});

app.get('/api/templates/:id', (req, res) => {
  try {
    const config = getTemplateConfig(req.params.id);
    res.json({ id: config.id, name: config.name, width: config.width, height: config.height, fields: config.fields });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// Create (or replace) a template: multipart/form-data with
//   image  -> the template file
//   config -> JSON string: { "name": "...", "fields": [ ... ] }
app.post('/api/templates/:id', upload.single('image'), (req, res) => {
  try {
    const id = req.params.id;
    if (!/^[a-zA-Z0-9_-]+$/.test(id)) {
      return res.status(400).json({ error: 'Template id must be alphanumeric/dash/underscore only' });
    }
    if (!req.file) return res.status(400).json({ error: 'Missing image file' });

    let fields;
    try {
      fields = JSON.parse(req.body.config || '{}');
    } catch {
      return res.status(400).json({ error: 'config must be valid JSON' });
    }

    const dir = path.join(TEMPLATES_DIR, id);
    fs.mkdirSync(dir, { recursive: true });

    const ext = path.extname(req.file.originalname) || '.png';
    const imageFilename = `template${ext}`;
    fs.writeFileSync(path.join(dir, imageFilename), req.file.buffer);

    const config = {
      name: fields.name || id,
      image: imageFilename,
      width: fields.width,
      height: fields.height,
      fields: fields.fields || [],
    };
    fs.writeFileSync(path.join(dir, 'template.json'), JSON.stringify(config, null, 2));

    res.status(201).json({ id, ...config });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

function buildDriveFilename(templateId, fields) {
  const namey = fields.reviewer_name || fields.name;
  const base = namey ? `Review - ${namey}` : templateId;
  const safe = String(base).replace(/[\\/:*?"<>|]/g, '').trim();
  return `${safe}.png`;
}

// Main Zapier-facing endpoint: render a template with field values.
// POST /api/render/:templateId   body: { "fieldName": "value", ... }
// If GOOGLE_SERVICE_ACCOUNT_KEY(_BASE64) and DRIVE_FOLDER_ID are configured,
// the rendered image is also uploaded to that Drive folder.
// Response: { templateId, mimeType, image: "<base64>", drive?: { id, webViewLink } }
app.post('/api/render/:id', async (req, res) => {
  try {
    const config = getTemplateConfig(req.params.id);
    const canvas = await renderTemplate(config, req.body || {});
    const buffer = canvas.toBuffer('image/png');

    const response = {
      templateId: config.id,
      mimeType: 'image/png',
      image: buffer.toString('base64'),
    };

    const folderId = process.env.DRIVE_FOLDER_ID;
    if (folderId) {
      const filename = buildDriveFilename(config.id, req.body || {});
      response.drive = await uploadBuffer(buffer, filename, 'image/png', folderId);
    }

    res.json(response);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

module.exports = app;

if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => {
    console.log(`ImageApp server listening on port ${PORT}`);
    if (!process.env.API_KEY) {
      console.warn('WARNING: API_KEY not set — endpoints are unauthenticated.');
    }
  });
}
