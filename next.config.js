/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    // @libsql/client is server-only; keep it external to the server bundle.
    serverComponentsExternalPackages: ["@libsql/client"],
  },
};

module.exports = nextConfig;
