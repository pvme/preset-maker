// functions/handlers/authCallback.js

const fetch = require('node-fetch');
const admin = require('firebase-admin');
const { getSecret } = require('../lib/secrets');
const config = require('../config');

async function authCallbackHandler(req, res) {
  const code = req.query.code;
  if (!code) return res.status(400).send("Missing code");

  const clientId = await getSecret('GITHUB_OAUTH_CLIENT_ID');
  const clientSecret = await getSecret('GITHUB_OAUTH_CLIENT_SECRET');

  // Build same redirect URI used in authStart
  const redirectTarget = req.query.redirect || config.WEB_CLIENT_URL;

  const redirectUri =
    `https://authcallbackv2-bi6xdqcqpq-uc.a.run.app?redirect=` +
    encodeURIComponent(redirectTarget);

  // Exchange code → GitHub access token
  const tokenRes = await fetch(`https://github.com/login/oauth/access_token`, {
    method: 'POST',
    headers: { Accept: 'application/json' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      redirect_uri: redirectUri
    })
  });

  const tokenJson = await tokenRes.json();
  const accessToken = tokenJson.access_token;

  // Fetch user info from GitHub
  const userRes = await fetch(`https://api.github.com/user`, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  const user = await userRes.json();

  function withQueryBeforeHash(target, q) {
    const [base, hash] = target.split("#");
    let url = `${base}?${q}`;
    if (hash) url += `#${hash}`;
    return url;
  }

  if (!config.TRUSTED_USERS.includes(user.login)) {
    return res.redirect(
      withQueryBeforeHash(redirectTarget, "auth_error=unauthorised")
    );
  }

  // Create Firebase custom token
  const firebaseToken = await admin.auth().createCustomToken(
    user.id.toString(),
    { username: user.login }
  );

  return res.redirect(
    withQueryBeforeHash(redirectTarget, `authToken=${firebaseToken}`)
  );
}

module.exports = { authCallbackHandler };
