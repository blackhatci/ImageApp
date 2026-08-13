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

function fontString(fontSize, field) {
  const weight = field.fontWeight ? `${field.fontWeight} ` : '';
  const family = field.fontFamily || 'sans-serif';
  return `${weight}${fontSize}px ${family}`;
}

// Greedy word-wrap: splits `text` into lines that fit within `maxWidth`.
// No truncation here — callers decide what to do if too many lines result.
function wrapText(ctx, text, maxWidth) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (maxWidth && ctx.measureText(candidate).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [''];
}

function truncateLines(ctx, lines, maxLines, maxWidth) {
  const kept = lines.slice(0, maxLines);
  const last = kept[maxLines - 1];
  let truncated = last;
  while (truncated.length > 1 && maxWidth && ctx.measureText(`${truncated}…`).width > maxWidth) {
    truncated = truncated.slice(0, -1);
  }
  kept[maxLines - 1] = truncated === last ? last : `${truncated}…`;
  return kept;
}

// Finds the largest font size (between field.minFontSize and field.fontSize)
// at which the text wraps to fit within the field's width/height/maxLines,
// so text shrinks to fit its box instead of spilling out or getting cut off.
function fitText(ctx, field, text) {
  const maxFontSize = field.fontSize || 32;
  const minFontSize = field.minFontSize || 14;
  const lineHeightMultiplier = field.lineHeight || 1.2;

  let fontSize = maxFontSize;
  let lines = [];
  let lineHeight = 0;

  for (; fontSize >= minFontSize; fontSize -= 1) {
    ctx.font = fontString(fontSize, field);
    lines = wrapText(ctx, text, field.width);
    lineHeight = fontSize * lineHeightMultiplier;
    const totalHeight = lineHeight * lines.length;

    const fitsHeight = !field.height || totalHeight <= field.height;
    const fitsMaxLines = !field.maxLines || lines.length <= field.maxLines;
    if (fitsHeight && fitsMaxLines) break;
  }

  if (fontSize < minFontSize) {
    fontSize = minFontSize;
    ctx.font = fontString(fontSize, field);
    lines = wrapText(ctx, text, field.width);
    lineHeight = fontSize * lineHeightMultiplier;
  }

  // Last-resort safety net: even at minFontSize, clamp + ellipsize so text
  // never renders outside the box.
  let allowedLines = field.maxLines;
  if (field.height) {
    const byHeight = Math.max(1, Math.floor(field.height / lineHeight));
    allowedLines = allowedLines ? Math.min(allowedLines, byHeight) : byHeight;
  }
  if (allowedLines && lines.length > allowedLines) {
    lines = truncateLines(ctx, lines, allowedLines, field.width);
  }

  return { fontSize, lines, lineHeight };
}

function drawTextField(ctx, field, rawValue) {
  const value = rawValue !== undefined && rawValue !== null && rawValue !== ''
    ? rawValue
    : field.default || '';
  if (!value) return;

  ctx.save();
  ctx.fillStyle = field.color || '#000000';
  ctx.textBaseline = 'alphabetic';

  const align = field.align || 'left';
  ctx.textAlign = align;

  const { lines, lineHeight } = field.width
    ? fitText(ctx, field, value)
    : (() => {
        ctx.font = fontString(field.fontSize || 32, field);
        return { lines: String(value).split('\n'), lineHeight: (field.fontSize || 32) * (field.lineHeight || 1.2) };
      })();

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

module.exports = { renderTemplate, wrapText, fitText };
