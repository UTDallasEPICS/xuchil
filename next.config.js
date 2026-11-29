/** @type {import('next').NextConfig} */
const nextConfig = {
  // Dev only (`pnpm dev`): lets phones on the same Wi-Fi open the site by the computer's
  // address (e.g. http://192.168.50.211:3000). Without it Next.js blocks its dev scripts and
  // live-reload connection for any address but localhost, so the page loads but buttons do
  // nothing. Has no effect on production builds.
  allowedDevOrigins: ['192.168.*.*'],
}

module.exports = nextConfig
