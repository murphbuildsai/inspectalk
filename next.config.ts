import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  // Microphone/camera are needed by the Napster Web SDK on this origin only.
  { key: "Permissions-Policy", value: "microphone=(self), camera=(self), geolocation=()" },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // The Web SDK can lazily load these optional packages for features we do not use.
  // Keep them out of the client bundle resolution (documented SDK guidance).
  turbopack: {
    resolveAlias: {
      "@tensorflow/tfjs": "./src/lib/empty-module.ts",
      "@tensorflow-models/face-landmarks-detection": "./src/lib/empty-module.ts",
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
