import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      // The leagues list page was removed; exact match, so /leagues/[id] is untouched.
      { source: "/leagues", destination: "/discover", permanent: false },
      // The About page was removed; send old links to the front door.
      { source: "/about", destination: "/", permanent: false },
    ];
  },
};

export default nextConfig;
