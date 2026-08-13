// Draws the field bounding boxes from a template.json onto its image so
// coordinates can be visually checked against a reference mockup.
const fs = require('fs');
const path = require('path');
const { createCanvas, loadImage } = require('@napi-rs/canvas');

const templateId = process.argv[2];
if (!templateId) {
  console.error('Usage: node scripts/debug-boxes.js <template-id> [outPath]');
  process.exit(1);
}

const dir = path.join(__dirname, '..', 'templates', templateId);
const config = JSON.parse(fs.readFileSync(path.join(dir, 'template.json'), 'utf8'));

(async () => {
  const image = await loadImage(path.join(dir, config.image));
  const canvas = createCanvas(config.width, config.height);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image, 0, 0, config.width, config.height);

  ctx.strokeStyle = 'red';
  ctx.lineWidth = 3;
  ctx.font = '20px sans-serif';
  ctx.fillStyle = 'red';
  for (const field of config.fields) {
    ctx.strokeRect(field.x, field.y, field.width, field.height);
    ctx.fillText(field.name, field.x + 6, field.y - 8 < 20 ? field.y + 24 : field.y - 8);
  }

  const outPath = process.argv[3] || path.join(dir, 'debug-boxes.png');
  fs.writeFileSync(outPath, canvas.toBuffer('image/png'));
  console.log('Wrote', outPath);
})();
