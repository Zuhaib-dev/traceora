/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  async redirects() {
    return ["/og.jpg", "/opengraph-image.jpg"]
      .map((source) => ({
        source,
        destination: "/og.png",
        permanent: true,
      }))
      .concat([
        {
          source: "/docs/preview/:path*",
          destination: "/docs/:path*",
          permanent: true,
        },
      ]);
  },
};

export default nextConfig;
