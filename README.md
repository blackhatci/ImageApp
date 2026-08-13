# ImageApp

A small HTTP service that takes an image template plus a set of named text
fields, and renders a finished image with the field values drawn onto it —
built to sit behind a Zapier "Webhooks by Zapier" step.

Flow: **Zapier trigger → POST field values to this app → app returns the
rendered image (base64 PNG) → Zapier uses it in a later step** (email,
Slack, Google Drive upload, etc.).

## Quick start

```bash
npm install
cp .env.example .env   # set API_KEY to a real secret
npm run example:build  # generates a demo template at templates/example-quote-card
npm start               # listens on PORT (default 3000)
```

Test it:

```bash
curl -X POST http://localhost:3000/api/render/example-quote-card \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $API_KEY" \
  -d '{"quote": "Ship it.", "author": "You"}'
```

The response is `{ "templateId", "mimeType": "image/png", "image": "<base64>" }`.

## How to create fields on an image

Each template is a folder under `templates/<template-id>/` containing:

- `template.png` (or `.jpg`) — the base image
- `template.json` — the field definitions

A **field** is a named text box positioned on top of the image. Example
(`templates/example-quote-card/template.json`):

```json
{
  "name": "Example Quote Card",
  "image": "template.png",
  "width": 1200,
  "height": 630,
  "fields": [
    {
      "name": "quote",
      "type": "text",
      "x": 100,
      "y": 180,
      "width": 1000,
      "height": 220,
      "fontSize": 54,
      "fontFamily": "sans-serif",
      "fontWeight": "bold",
      "color": "#ffffff",
      "align": "center",
      "verticalAlign": "middle",
      "maxLines": 3,
      "lineHeight": 1.25,
      "default": "Your quote goes here"
    }
  ]
}
```

`name` is the key Zapier will send a value for (`{"quote": "..."}` in the
POST body). Field properties:

| Property        | Meaning                                                             |
|------------------|----------------------------------------------------------------------|
| `x`, `y`         | Top-left corner of the text box, in pixels                          |
| `width`, `height`| Box size — enables word-wrap, auto-fit, and center/middle alignment |
| `fontSize`       | Starting/max font size — text auto-shrinks down from here to fit    |
| `minFontSize`    | Smallest size auto-shrink will go before falling back to `…` truncation (default `14`) |
| `fontFamily`, `fontWeight` | Standard CSS-style font properties                         |
| `color`          | Any CSS color (`#fff`, `rgb(...)`, named colors)                    |
| `align`          | `left` \| `center` \| `right` (horizontal)                          |
| `verticalAlign`  | `top` \| `middle` \| `bottom` (only used when `height` is set)      |
| `maxLines`       | Optional hard cap on line count (combined with `height` if both set) |
| `lineHeight`     | Multiplier on font size for line spacing                            |
| `default`        | Value used if Zapier doesn't send this field                        |

When both `width` and `height` are set, text auto-shrinks (down to
`minFontSize`) so it always fits inside the box instead of overflowing —
useful for variable-length input like review text. If it still doesn't fit
at `minFontSize`, the last line is truncated with `…` as a last resort.

### Adding a new template

**Option A — drop in the files by hand:** create
`templates/my-template/template.png` and `templates/my-template/template.json`
following the schema above, then commit them.

**Option B — upload via the API:**

```bash
curl -X POST http://localhost:3000/api/templates/my-template \
  -H "Authorization: Bearer $API_KEY" \
  -F "image=@/path/to/design.png" \
  -F 'config={"name":"My Template","fields":[{"name":"headline","x":80,"y":100,"width":900,"fontSize":48,"color":"#000"}]}'
```

To find the right `x`/`y`/`width` coordinates, open your template image in
any editor (Photoshop, Figma, Preview) — the pixel coordinates you see there
map directly to the field's `x`/`y`. Render a test image and adjust.

### Custom fonts

Drop `.ttf`/`.otf` files into a `fonts/` folder at the project root; they're
auto-registered at startup under a `fontFamily` matching the filename (e.g.
`fonts/Poppins-Bold.ttf` → `"fontFamily": "Poppins-Bold"`).

## API

All routes except `GET /health` require the API key (see Auth below).

- `GET /health` — liveness check, no auth
- `GET /api/templates` — list all templates with their field schemas
- `GET /api/templates/:id` — get one template's schema
- `POST /api/templates/:id` — create/replace a template (multipart: `image` file + `config` JSON string)
- `POST /api/render/:id` — render a template; JSON body is `{ "<fieldName>": "<value>", ... }`, response is `{ templateId, mimeType, image: "<base64>" }`

## Auth

Set `API_KEY` in the environment. Requests must include either:

- `Authorization: Bearer <API_KEY>`, or
- `X-Api-Key: <API_KEY>`

If `API_KEY` is unset, auth is disabled (local dev only — never deploy
without setting it).

## Wiring up Zapier

1. **Deploy this app** somewhere with a public URL (Render, Railway, Fly.io,
   a VPS, etc.) and set the `API_KEY` env var there.
2. In your Zap, add a **Webhooks by Zapier** action → **POST**.
3. URL: `https://your-app.example.com/api/render/<template-id>`
4. Payload type: `json`
5. Data: map each field name to the value from your trigger step, e.g.
   `quote` → `{{Quote text from trigger}}`, `author` → `{{Name from trigger}}`
6. Headers: `Authorization: Bearer <API_KEY>`
7. The webhook step's output includes `image` (base64 PNG). To turn that
   into a usable file for a later step (e.g. attach to an email, upload to
   Drive), add a **Code by Zapier** (Node.js) step that decodes it:

   ```js
   const buffer = Buffer.from(inputData.image, 'base64');
   output = [{ file: buffer.toString('base64'), filename: 'output.png' }];
   ```

   Or use Zapier's built-in "Convert to File" via a formatter step pointed
   at `data:image/png;base64,{{image}}`, then feed that file into whatever
   downstream action you need.

## Notes

- Rendering uses `@napi-rs/canvas` (prebuilt binaries, no native build step),
  so it deploys cleanly on most Node hosts without extra system packages.
- Images render at the template's native resolution; keep templates at the
  size you want the final output to be.
