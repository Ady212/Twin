import type { NextConfig } from "next";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

const nextConfig: NextConfig = {
  output: "export", // plain static files: free hosting anywhere (GitHub Pages, Vercel, Netlify)
  basePath,
  images: { unoptimized: true },
  trailingSlash: true,
};

export default nextConfig;
