// functions/lib/emoji-map.js

const FALLBACK_ICON = "https://img.pvme.io/images/xIoe7kR.png";
const EMOJI_MAP_URL =
  "https://raw.githubusercontent.com/pvme/pvme-settings/refs/heads/master/emojis/emojis_v2.json";

const PVME_CDN = "https://img.pvme.io/images/";
const DISCORD_CDN = "https://cdn.discordapp.com/emojis/";

let ICON_LOOKUP = null;

async function rawGithubJSONRequest(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

async function loadIconMap() {
  if (ICON_LOOKUP) return ICON_LOOKUP;

  const json = await rawGithubJSONRequest(EMOJI_MAP_URL);
  const map = {};

  for (const category of json.categories) {
    for (const emoji of category.emojis) {
      if (!emoji.id) continue;

      const id = emoji.id.toLowerCase();
      map[id] = emoji;

      if (Array.isArray(emoji.id_aliases)) {
        for (const alias of emoji.id_aliases) {
          map[alias.toLowerCase()] = emoji;
        }
      }

      if (emoji.name) {
        map[emoji.name.replace(/\s+/g, "").toLowerCase()] = emoji;
      }
    }
  }

  ICON_LOOKUP = map;
  return map;
}

module.exports = {
  loadIconMap,
  FALLBACK_ICON,
  PVME_CDN,
  DISCORD_CDN,
};
