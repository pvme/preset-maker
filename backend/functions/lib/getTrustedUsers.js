// functions/lib/getTrustedUsers.js

const config = require('../config');

async function getTrustedUsers() {
  return config.TRUSTED_USERS;
}

module.exports = { getTrustedUsers };
