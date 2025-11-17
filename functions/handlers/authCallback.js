// functions/handlers/authCallback.js

const fetch = require('node-fetch');
const admin = require('firebase-admin');
const { getSecret } = require('../lib/secrets');

async function authCallbackHandler(req, res) {
  const code = req.query.code;
  if (!code) return res.status(400).send("Missing code");

  const clientId = await getSecret('GITHUB_OAUTH_CLIENT_ID');
  const clientSecret = await getSecret('GITHUB_OAUTH_CLIENT_SECRET');

  // Exchange code → GitHub access token
  const tokenRes = await fetch(`https://github.com/login/oauth/access_token`, {
    method: 'POST',
    headers: { Accept: 'application/json' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      code
    })
  });

  const tokenJson = await tokenRes.json();
  const accessToken = tokenJson.access_token;

  // Fetch user info
  const userRes = await fetch(`https://api.github.com/user`, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  const user = await userRes.json();

  // Make Firebase custom token
  const firebaseToken = await admin.auth().createCustomToken(user.id.toString(), {
    username: user.login
  });

  // Redirect back to frontend with the token
  // (Both prod + test handled here)
  const redirectTarget = req.query.redirect || 'https://pvme.io/preset-maker';
  res.redirect(`${redirectTarget}?authToken=${firebaseToken}`);
}

module.exports = { authCallbackHandler };
