import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  allowedDevOrigins: ['192.168.1.81'],
  outputFileTracingIncludes: {
    '/api/audio-tracks': ['./public/audio/**/*'],
  },
};

export default nextConfig;

