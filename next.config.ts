import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // native ONNX runtime for local embeddings must not be bundled
  serverExternalPackages: ["@huggingface/transformers", "onnxruntime-node", "sharp"],
  partialPrefetching: true,
  // Keep server functions under Vercel's 250 MB limit: only the Linux ONNX binary is needed there.
  // transformers.js loads onnxruntime-node dynamically, so tracing misses it: include it explicitly.
  outputFileTracingIncludes: {
    "/*": [
      "node_modules/onnxruntime-node/package.json",
      "node_modules/onnxruntime-node/dist/**",
      "node_modules/onnxruntime-node/lib/**",
      "node_modules/onnxruntime-node/bin/napi-v*/linux/x64/**",
      "node_modules/onnxruntime-common/**",
    ],
  },
  outputFileTracingExcludes: {
    "/*": [
      "node_modules/onnxruntime-node/bin/napi-v*/darwin/**",
      "node_modules/onnxruntime-node/bin/napi-v*/win32/**",
      "node_modules/onnxruntime-node/bin/napi-v*/linux/arm64/**",
      "node_modules/onnxruntime-web/**",
      ".cache/**",
      "scripts/seed/.cache/**",
    ],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async rewrites() {
    return [
      // Public editor profiles live at /@handle; the route is /e/[handle].
      { source: "/@:handle", destination: "/e/:handle" },
    ];
  },
};

export default nextConfig;
