import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  // The online demo answers /api itself, see pages/api. Everywhere else it goes to the Express server.
  rewrites: async () => process.env.NEXT_PUBLIC_DEMO ? [] : [{ source: "/api/:path*", destination: `${process.env.API_URL || "http://localhost:5001"}/api/:path*` }],
  outputFileTracingIncludes: { "/api/*": ["./schema.sql"] },
  headers: async () => process.env.NEXT_PUBLIC_DEMO ? [{
    source: "/:path*",
    headers: [{ key: "X-Robots-Tag", value: "noindex" }, { key: "X-Content-Type-Options", value: "nosniff" }, { key: "X-Frame-Options", value: "DENY" }],
  }] : [],
};

export default nextConfig;
