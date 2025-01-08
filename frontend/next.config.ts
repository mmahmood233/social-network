import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    domains: ['localhost'], // Allow images from our backend
  },
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: 'http://localhost:8800/api/:path*', // Proxy API requests to our backend
      },
    ];
  },
};

export default nextConfig;
