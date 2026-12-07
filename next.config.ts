import type { NextConfig } from 'next'

const apiUrl = process.env.API_URL ?? 'http://localhost:8000'

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async rewrites() {
    return [
      {
        source: '/api/file/:path*',
        destination: `${apiUrl}/file/:path*`,
      },
    ]
  },
}

export default nextConfig
