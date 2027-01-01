import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The JSON-file mock store lives in ./data; keep it out of file tracing.
  outputFileTracingExcludes: { "*": ["./data/**"] },
  // Delivery photos are resized on the phone, but leave headroom for the upload.
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
};

export default nextConfig;
