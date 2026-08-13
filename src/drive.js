const { google } = require('googleapis');
const { Readable } = require('stream');

let driveClient = null;

function getCredentials() {
  const b64 = process.env.GOOGLE_SERVICE_ACCOUNT_KEY_BASE64;
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_KEY;
  const json = b64 ? Buffer.from(b64, 'base64').toString('utf8') : raw;
  if (!json) return null;
  return JSON.parse(json);
}

function getDriveClient() {
  if (driveClient) return driveClient;
  const credentials = getCredentials();
  if (!credentials) {
    throw new Error('Google service account credentials not configured (set GOOGLE_SERVICE_ACCOUNT_KEY_BASE64 or GOOGLE_SERVICE_ACCOUNT_KEY)');
  }
  const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/drive.file'],
  });
  driveClient = google.drive({ version: 'v3', auth });
  return driveClient;
}

// Uploads a buffer to a Drive folder. Returns { id, webViewLink }.
async function uploadBuffer(buffer, filename, mimeType, folderId) {
  const drive = getDriveClient();
  const res = await drive.files.create({
    requestBody: {
      name: filename,
      parents: folderId ? [folderId] : undefined,
    },
    media: {
      mimeType,
      body: Readable.from(buffer),
    },
    fields: 'id, webViewLink',
  });
  return res.data;
}

module.exports = { uploadBuffer };
