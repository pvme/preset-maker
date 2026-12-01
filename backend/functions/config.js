// functions/config.js
module.exports = {
  REGION: process.env.FUNCTION_REGION || 'us-central1',
  BUCKET_NAME: process.env.BUCKET_NAME || 'preset-images',
  STATIC_EMBED_BASE_URL: process.env.STATIC_EMBED_BASE_URL || 'https://pvme.io/preset-maker-storage/embeds/',
  PRESET_COLLECTION: process.env.PRESET_COLLECTION || 'presets',
  WEB_CLIENT_URL: process.env.WEB_CLIENT_URL || 'https://pvme.io/preset-maker',
  DEV_CLIENT_URL: process.env.DEV_CLIENT_URL || 'http://localhost:3000/preset-maker',
  EMBED_CACHE_SECONDS: parseInt(process.env.EMBED_CACHE_SECONDS, 10) || 86400,
  RENDER_FUNCTION_URL: process.env.RENDER_FUNCTION_URL || 'https://renderpresetimagev2-bi6xdqcqpq-uc.a.run.app',
  TRUSTED_USERS: [
    "rsnx222",
    "Crisnyc",
    "obelexrs",
    "Tinky1rs",
    "Porfet",
    "Chrash1",
    "zzLinie",
    "Rcm37",
    "Mioneee",
    "ryyhen",
    "beausz",
    "Epsilon39"
  ],
};
