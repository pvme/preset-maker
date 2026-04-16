const { getFileContent } = require("./github");

async function loadPresetSource(id) {
  const content = await getFileContent(`presets/${id}.json`);
  return JSON.parse(content);
}

module.exports = { loadPresetSource };
