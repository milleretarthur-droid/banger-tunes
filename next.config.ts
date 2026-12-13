import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // L'ancienne adresse /bac devient /digger (les liens déjà partagés continuent de marcher).
  async redirects() {
    return [
      { source: "/bac", destination: "/digger", permanent: true },
      { source: "/bac/:username", destination: "/digger/:username", permanent: true },
    ];
  },
};

export default nextConfig;
