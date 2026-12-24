export default {
  devIndicators: false,
  images: { unoptimized: true },
  async redirects() {
    return [
      "/events/:path*",
      "/gatherings/:path*",
      "/admin/events/:path*",
      "/admin/gatherings/:path*",
    ].map((source) => ({ source, destination: "/", permanent: false }));
  },
};
