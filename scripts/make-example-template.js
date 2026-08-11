// One-off script: generates a simple placeholder background image
// and its template.json so the repo ships with a working example.
const fs = require('fs');
const path = require('path');
const { createCanvas } = require('@napi-rs/canvas');

const dir = path.join(__dirname, '..', 'templates', 'example-quote-card');
fs.mkdirSync(dir, { recursive: true });

const width = 1200;
const height = 630;
const canvas = createCanvas(width, height);
const ctx = canvas.getContext('2d');

const gradient = ctx.createLinearGradient(0, 0, width, height);
gradient.addColorStop(0, '#1f2937');
gradient.addColorStop(1, '#111827');
ctx.fillStyle = gradient;
ctx.fillRect(0, 0, width, height);

ctx.strokeStyle = 'rgba(255,255,255,0.15)';
ctx.lineWidth = 4;
ctx.strokeRect(40, 40, width - 80, height - 80);

fs.writeFileSync(path.join(dir, 'template.png'), canvas.toBuffer('image/png'));

const config = {
  name: 'Example Quote Card',
  image: 'template.png',
  width,
  height,
  fields: [
    {
      name: 'quote',
      type: 'text',
      x: 100,
      y: 180,
      width: 1000,
      height: 220,
      fontSize: 54,
      fontFamily: 'sans-serif',
      fontWeight: 'bold',
      color: '#ffffff',
      align: 'center',
      verticalAlign: 'middle',
      maxLines: 3,
      lineHeight: 1.25,
      default: 'Your quote goes here',
    },
    {
      name: 'author',
      type: 'text',
      x: 100,
      y: 470,
      width: 1000,
      height: 60,
      fontSize: 30,
      fontFamily: 'sans-serif',
      color: '#9ca3af',
      align: 'center',
      verticalAlign: 'middle',
      maxLines: 1,
      default: '— Author Name',
    },
  ],
};

fs.writeFileSync(path.join(dir, 'template.json'), JSON.stringify(config, null, 2));
console.log('Example template created at', dir);
