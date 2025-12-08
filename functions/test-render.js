// functions/test-render.js
const fs = require('fs');
const path = require('path');

// ---- FULL STORAGE STUB --------------------------------------------------
// Overrides @google-cloud/storage before render.js imports it
class LocalBucketFile {
  constructor(outputName) {
    this.outputName = outputName;
  }

  async save(buffer) {
    const outPath = path.join(__dirname, 'test-output.png');
    fs.writeFileSync(outPath, buffer);
    console.log('Saved test render →', outPath);
  }
}

class LocalBucket {
  file(outputName) {
    return new LocalBucketFile(outputName);
  }
}

class LocalStorage {
  bucket() {
    return new LocalBucket();
  }
}

// Patch the storage module BEFORE requiring render.js
require.cache[require.resolve('@google-cloud/storage')] = {
  exports: { Storage: LocalStorage }
};
// -------------------------------------------------------------------------

const { renderAndSaveImage } = require('./lib/render');

const TEST_ID = 'tMuyou4W6NwQfxFM746K';

(async () => {
  await renderAndSaveImage(TEST_ID, true);
})();
