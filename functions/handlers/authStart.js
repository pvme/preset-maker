// functions/handlers/authStart.js

const { getSecret } = require('../lib/secrets');
const crypto = require('crypto');
const config = require('../config');

async function authStartHandler(req, res) {
  const clientId = await getSecret('GITHUB_OAUTH_CLIENT_ID');

  const state = crypto.randomBytes(16).toString('hex');

  const redirectTarget =
    req.query.redirect ||
    req.headers.referer ||
    config.WEB_CLIENT_URL;

  const callbackUrl =
    `https://authcallbackv2-bi6xdqcqpq-uc.a.run.app?redirect=` +
    encodeURIComponent(redirectTarget);

  const authUrl =
    `https://github.com/login/oauth/authorize` +
    `?client_id=${clientId}` +
    `&scope=read:user` +
    `&state=${state}` +
    `&redirect_uri=${encodeURIComponent(callbackUrl)}`;

  res.redirect(authUrl);
}

module.exports = { authStartHandler };
