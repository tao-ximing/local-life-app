import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The floating dev badge sits on top of the bottom tab bar on phones.
  devIndicators: false,
  experimental: {
    // proxy.ts buffers every request body (before auth runs), so this must fit
    // one upload request (lib/server/uploads.ts MAX_REQUEST_BYTES = 25 MB) plus
    // multipart overhead, and no more. Clients upload batches one file per request.
    proxyClientMaxBodySize: "26mb",
  },
};

export default nextConfig;
