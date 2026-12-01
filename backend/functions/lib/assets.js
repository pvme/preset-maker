// lib/assets.js

const path = require("path");
const { loadImage } = require("canvas");

function loadLocal(name) {
  return loadImage(path.resolve(__dirname, "..", "assets", name));
}

module.exports = {
  loadLocal,
};
