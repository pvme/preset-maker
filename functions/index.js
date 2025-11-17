// functions/index.js
if (process.env.NODE_ENV === 'development') {
  require('dotenv').config();
}

// 1) Initialize Admin SDK
const admin = require("firebase-admin");
if (!admin.apps.length) {
  admin.initializeApp();
}

// 2) Pull in the HTTP trigger factory
const { onRequest } = require("firebase-functions/v2/https");

// 3) Config & handlers
const {
  REGION,
  WEB_CLIENT_URL,
  DEV_CLIENT_URL
} = require("./config");

const { uploadPresetHandler } = require("./handlers/uploadPreset");
const { presetEmbedHandler } = require("./handlers/presetEmbed");
const { renderPresetImageHandler } = require("./handlers/renderPresetImage");
const { onPresetWriteHandler } = require("./handlers/onPresetWrite");
const { getPresetHandler } = require("./handlers/getPreset");
const { authStartHandler } = require('./handlers/authStart');
const { authCallbackHandler } = require('./handlers/authCallback');

// 4) Exports

// — HTTP endpoints
exports.uploadPresetV2 = onRequest({ region: REGION }, uploadPresetHandler);
exports.getPresetV2 = onRequest({ region: REGION }, getPresetHandler);
exports.presetEmbedV2 = onRequest({ region: REGION }, presetEmbedHandler);
exports.renderPresetImageV2 = onRequest({ region: REGION }, renderPresetImageHandler);
exports.authStartV2 = onRequest({ region: REGION }, authStartHandler);
exports.authCallbackV2 = onRequest({ region: REGION }, authCallbackHandler);

// — GitHub webhook: re-render images on GitHub preset updates
exports.onPresetWrite = onRequest(
  {
    region: REGION,
    bodyParser: false
  },
  onPresetWriteHandler
);
