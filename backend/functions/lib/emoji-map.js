// functions/lib/emoji-map.js

const FALLBACK_ICON = "https://img.pvme.io/images/xIoe7kR.png";
const EMOJI_MAP_URL =
  "https://raw.githubusercontent.com/pvme/pvme-settings/refs/heads/master/emojis/emojis_v2.json";

const PVME_CDN = "https://img.pvme.io/images/";
const DISCORD_CDN = "https://cdn.discordapp.com/emojis/";

// IMPORTANT: new cache name to avoid warm-instance poisoning
let ICON_LOOKUP_V2 = null;

async function rawGithubJSONRequest(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

async function loadIconMap() {
  if (ICON_LOOKUP_V2) return ICON_LOOKUP_V2;

  const json = await rawGithubJSONRequest(EMOJI_MAP_URL);

  const map = {
    byId: {},
    byLabel: {},
    byName: {},
    bySlot: {},
  };

  for (const category of json.categories) {
    for (const emoji of category.emojis) {
      if (!emoji.id) continue;

      const idKey = emoji.id.toLowerCase();
      map.byId[idKey] = emoji;

      // ID aliases behave exactly like IDs
      if (Array.isArray(emoji.id_aliases)) {
        for (const alias of emoji.id_aliases) {
          map.byId[alias.toLowerCase()] = emoji;
        }
      }

      if (typeof emoji.preset_slot === "number") {
        if (!map.bySlot[emoji.preset_slot]) {
          map.bySlot[emoji.preset_slot] = [];
        }
        map.bySlot[emoji.preset_slot].push(emoji);
      }

      // Optional explicit label (secondary)
      if (emoji.label) {
        const labelKey = emoji.label.trim().toLowerCase();
        if (!map.byLabel[labelKey]) {
          map.byLabel[labelKey] = emoji;
        }
      }

      // Name is last-resort fallback only
      if (emoji.name) {
        const nameKey = emoji.name.replace(/\s+/g, "").toLowerCase();
        if (!map.byName[nameKey]) {
          map.byName[nameKey] = emoji;
        }
      }
    }
  }

  ICON_LOOKUP_V2 = map;
  return map;
}

module.exports = {
  loadIconMap,
  FALLBACK_ICON,
  PVME_CDN,
  DISCORD_CDN,
};
