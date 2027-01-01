import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The JSON-file mock store lives in ./data; keep it out of file tracing.
  outputFileTracingExcludes: { "*": ["./data/**"] },
};

export default nextConfig;
