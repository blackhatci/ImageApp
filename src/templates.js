const fs = require('fs');
const path = require('path');

const TEMPLATES_DIR = path.join(__dirname, '..', 'templates');

/**
 * Each template lives in templates/<id>/ and has:
 *   - template.(png|jpg)  -> the base image
 *   - template.json       -> { name, image, width, height, fields: [...] }
 */

function listTemplates() {
  if (!fs.existsSync(TEMPLATES_DIR)) return [];
  return fs
    .readdirSync(TEMPLATES_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .filter((id) => fs.existsSync(path.join(TEMPLATES_DIR, id, 'template.json')));
}

function getTemplateConfig(templateId) {
  const configPath = path.join(TEMPLATES_DIR, templateId, 'template.json');
  if (!fs.existsSync(configPath)) {
    throw Object.assign(new Error(`Template "${templateId}" not found`), { status: 404 });
  }
  const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  config.id = templateId;
  config.dir = path.join(TEMPLATES_DIR, templateId);
  config.imagePath = path.join(config.dir, config.image);
  return config;
}

module.exports = { TEMPLATES_DIR, listTemplates, getTemplateConfig };
