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
          source: "/docs/v1",
          destination: "/docs/checkout",
          permanent: true,
        },
        {
          source: "/docs/v1/:path+",
          destination: "/docs/:path+",
          permanent: true,
        },
        {
          source: "/docs/preview/:path*",
          destination: "/docs/:path*",
          permanent: true,
        },
      ]);
  },
};

export default nextConfig;
