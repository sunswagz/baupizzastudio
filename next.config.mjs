/** @type {import('next').NextConfig} */
const nextConfig = {
  // Electron desktop runs as a per-user install, so Next.js can maintain its cache.
  distDir: process.env.NEXT_DIST_DIR || '.next',
};
export default nextConfig;
