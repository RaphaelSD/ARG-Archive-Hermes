import { existsSync } from 'node:fs';

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  env: {
    NEXT_PUBLIC_CASE_MUSIC: String(existsSync('public/audio/background.mp3')),
  },
};

export default nextConfig;
