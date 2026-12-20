/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Standard server-capable output suitable for AWS EC2 deployment (never static export)
  images: {
    formats: ["image/avif", "image/webp"],
  },
};

export default nextConfig;
