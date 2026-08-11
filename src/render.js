const fs = require('fs');
const path = require('path');
const { createCanvas, loadImage, GlobalFonts } = require('@napi-rs/canvas');

// Auto-register any .ttf/.otf fonts dropped in the /fonts directory so
// templates can reference custom fontFamily names.
const FONTS_DIR = path.join(__dirname, '..', 'fonts');
if (fs.existsSync(FONTS_DIR)) {
  for (const file of fs.readdirSync(FONTS_DIR)) {
    if (/\.(ttf|otf)$/i.test(file)) {
      GlobalFonts.registerFromPath(path.join(FONTS_DIR, file), path.basename(file, path.extname(file)));
    }
  }
}

function buildFontString(field) {
  const weight = field.fontWeight ? `${field.fontWeight} ` : '';
  const size = field.fontSize || 32;
  const family = field.fontFamily || 'sans-serif';
  return `${weight}${size}px ${family}`;
}

// Greedy word-wrap: splits `text` into lines that fit within `maxWidth`,
// capped at `maxLines` (last line gets an ellipsis if content overflows).
function wrapText(ctx, text, maxWidth, maxLines) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (maxWidth && ctx.measureText(candidate).width > maxWidth && current) {
      lines.push(current);
      current = word;
      if (maxLines && lines.length === maxLines) {
        current = '';
        break;
      }
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);

  if (maxLines && lines.length > maxLines) {
    lines.length = maxLines;
  }
  if (maxLines && lines.length === maxLines) {
    const last = lines[maxLines - 1];
    let truncated = last;
    while (truncated.length > 1 && ctx.measureText(`${truncated}…`).width > maxWidth) {
      truncated = truncated.slice(0, -1);
    }
    if (truncated !== last && maxWidth) lines[maxLines - 1] = `${truncated}…`;
  }
  return lines;
}

function drawTextField(ctx, field, rawValue) {
  const value = rawValue !== undefined && rawValue !== null && rawValue !== ''
    ? rawValue
    : field.default || '';
  if (!value) return;

  ctx.save();
  ctx.font = buildFontString(field);
  ctx.fillStyle = field.color || '#000000';
  ctx.textBaseline = 'alphabetic';

  const align = field.align || 'left';
  ctx.textAlign = align;

  const lineHeight = (field.fontSize || 32) * (field.lineHeight || 1.2);
  const lines = field.width
    ? wrapText(ctx, value, field.width, field.maxLines)
    : String(value).split('\n');

  const totalHeight = lineHeight * lines.length;
  let startY = field.y;
  const vAlign = field.verticalAlign || 'top';
  if (field.height) {
    if (vAlign === 'middle') startY = field.y + (field.height - totalHeight) / 2 + lineHeight * 0.8;
    else if (vAlign === 'bottom') startY = field.y + field.height - totalHeight + lineHeight * 0.8;
    else startY = field.y + lineHeight * 0.8;
  } else {
    startY = field.y + lineHeight * 0.8;
  }

  let x = field.x;
  if (field.width) {
    if (align === 'center') x = field.x + field.width / 2;
    else if (align === 'right') x = field.x + field.width;
  }

  lines.forEach((line, i) => {
    ctx.fillText(line, x, startY + i * lineHeight);
  });

  ctx.restore();
}

async function renderTemplate(config, data) {
  const image = await loadImage(config.imagePath);
  const width = config.width || image.width;
  const height = config.height || image.height;

  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image, 0, 0, width, height);

  for (const field of config.fields || []) {
    if (field.type === 'image') continue; // image fields not yet supported
    drawTextField(ctx, field, data[field.name]);
  }

  return canvas;
}

module.exports = { renderTemplate, wrapText, buildFontString };
