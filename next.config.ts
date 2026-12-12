import type { NextConfig } from "next";
import { SITE_URL } from "./src/lib/site";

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
    return [
      { source: "/:path*", headers: securityHeaders },
      // The printable checklist (D-086) points search engines at the page it belongs to, so the page ranks, not the bare PDF.
      {
        source: "/downloads/move-in-move-out-inspection-checklist.pdf",
        headers: [{ key: "Link", value: `<${SITE_URL}/move-out-inspection-checklist>; rel="canonical"` }],
      },
    ];
  },
};

export default nextConfig;
