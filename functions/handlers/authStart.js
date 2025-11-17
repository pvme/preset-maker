// functions/handlers/authStart.js

const { getSecret } = require('../lib/secrets');
const crypto = require('crypto');

async function authStartHandler(req, res) {
  const clientId = await getSecret('GITHUB_OAUTH_CLIENT_ID');

  const state = crypto.randomBytes(16).toString('hex');

  const redirectUrl =
    `https://github.com/login/oauth/authorize` +
    `?client_id=${clientId}` +
    `&scope=read:user` +
    `&state=${state}`;

  res.redirect(redirectUrl);
}

module.exports = { authStartHandler };
