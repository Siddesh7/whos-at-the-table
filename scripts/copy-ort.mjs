// Copies ONNX Runtime Web's browser files into public/ort so the accent judge can load them.
import { cpSync, mkdirSync } from "node:fs";
const dist = "node_modules/onnxruntime-web/dist";
mkdirSync("public/ort", { recursive: true });
for (const f of ["ort.wasm.min.js", "ort-wasm-simd-threaded.wasm", "ort-wasm-simd-threaded.mjs"]) cpSync(`${dist}/${f}`, `public/ort/${f}`);
console.log("copied onnxruntime-web to public/ort");
