import type { NextConfig } from 'next'

const apiUrl = process.env.API_URL ?? 'http://localhost:8000'

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async rewrites() {
    return [
      {
        source: '/api/share/:path*',
        destination: `${apiUrl}/share/:path*`,
      },
    ]
  },
}

export default nextConfig
