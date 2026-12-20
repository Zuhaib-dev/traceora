/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  async redirects() {
    return ["/og.jpg", "/opengraph-image.jpg"].map((source) => ({
      source,
      destination: "/og.png",
      permanent: true,
    }));
  },
};

export default nextConfig;
