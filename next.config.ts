import type { NextConfig } from "next";
import { readerUrl } from "./src/lib/reader-url";
import {
  getSupabaseHostname,
  IMGBED_HOSTNAME,
} from "./src/lib/image-hosts";

const supabaseHostname = getSupabaseHostname();
const reader = readerUrl("/");

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/api/reader/public": ["./reader/.cache/runtime/server/**/*", "./reader/link-icons/*.png"],
  },
  // The studio keeps the reader's Origin when Pages forwards a Server Action.
  experimental: reader ? { serverActions: { allowedOrigins: [new URL(reader).host] } } : {},
  async headers() {
    return [
      ...["/auth/:path*", "/profile/:path*"].map(source => ({
        source,
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      })),
      {
        source: "/interact/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: `frame-ancestors 'self'${reader ? ` ${new URL(reader).origin}` : ""}`,
          },
          { key: "X-Robots-Tag", value: "noindex" },
        ],
      },
      {
        source: "/videos/:asset*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
      {
        source: "/videos/about/:asset*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
      {
        source: "/images/:asset*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
    ];
  },
  images: {
    minimumCacheTTL: 604800,
    remotePatterns: [
      ...(supabaseHostname
        ? [
            {
              protocol: "https" as const,
              hostname: supabaseHostname,
              pathname: "/storage/v1/object/public/**",
            },
          ]
        : []),
      {
        protocol: "https",
        hostname: "avatars.githubusercontent.com",
      },
      {
        protocol: "https",
        hostname: IMGBED_HOSTNAME,
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "**.bing.net",
        pathname: "/th/id/**",
      },
    ],
  },
};

export default nextConfig;
