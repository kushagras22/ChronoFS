import type { NextConfig } from 'next';

// Static export: `next build` writes a self-contained site to out/, deployable
// to any static host (GitHub Pages, Netlify, S3…).
const nextConfig: NextConfig = {
  output: 'export',
  reactStrictMode: true,
  images: { unoptimized: true },
};

export default nextConfig;
