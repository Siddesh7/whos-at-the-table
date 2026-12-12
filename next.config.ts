import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // The judge loads onnxruntime-web's WebAssembly build at runtime; keep it out of the bundle.
  serverExternalPackages: ["onnxruntime-web"],
  // Ship only the model files and the one wasm build the judge uses with the API route.
  outputFileTracingIncludes: {
    "/api/judge": [
      "./models/accent.onnx",
      "./models/accent-head.json",
      "./models/whisper/encoder_model_quantized.onnx",
      "./models/whisper/decoder_model_merged_quantized.onnx",
      "./models/whisper/mel_filters.json",
      "./models/whisper/decode.json",
      "./models/whisper/tokenizer.json",
      "./node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm",
      "./node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs",
    ],
  },
  outputFileTracingExcludes: {
    "/api/judge": [
      "./node_modules/onnxruntime-web/dist/*.map",
      "./node_modules/onnxruntime-web/dist/*jsep*",
      "./node_modules/onnxruntime-web/dist/*jspi*",
      "./node_modules/onnxruntime-web/dist/*asyncify*",
      "./node_modules/onnxruntime-web/dist/ort.all*",
      "./node_modules/onnxruntime-web/dist/ort.webgpu*",
      "./node_modules/onnxruntime-web/dist/ort.webgl*",
      "./node_modules/onnxruntime-web/lib/**",
    ],
  },
};

export default nextConfig;
