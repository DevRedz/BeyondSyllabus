/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Next buffers uploads in the proxy and cuts them at 10 MB by default. Course import allows 24 MB.
  experimental: { proxyClientMaxBodySize: "25mb" },
  serverExternalPackages: ["pdf-parse"],
};

module.exports = nextConfig;
