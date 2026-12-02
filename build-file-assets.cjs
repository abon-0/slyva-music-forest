const fs = require("node:fs");
const path = require("node:path");
const { gzipSync } = require("node:zlib");

const vendor = path.join(__dirname, "vendor");
const files = {
  module: "vision_bundle.mjs",
  loader: "wasm/vision_wasm_nosimd_internal.js",
  wasm: "wasm/vision_wasm_nosimd_internal.wasm",
  simdLoader: "wasm/vision_wasm_internal.js",
  simdWasm: "wasm/vision_wasm_internal.wasm",
  model: "hand_landmarker.task",
};
const bundle = {};
for (const [name, file] of Object.entries(files)) {
  const compressed = gzipSync(fs.readFileSync(path.join(vendor, file)), { level: 9 });
  bundle[name] = compressed.toString("base64");
}
const output = path.join(vendor, "vision-file-assets.js");
fs.writeFileSync(output, "// Generated from the bundled MediaPipe files. See LICENSE-MediaPipe.txt.\nglobalThis.sylvaFileVisionAssets = " + JSON.stringify(bundle) + ";\n");
console.log("Local-file MediaPipe bundle: " + fs.statSync(output).size + " bytes");
