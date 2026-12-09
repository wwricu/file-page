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
  async redirects() {
    return [
      {
        source: '/file/:key',
        destination: '/f/:key',
        permanent: true,
      },
    ]
  },
}

export default nextConfig
