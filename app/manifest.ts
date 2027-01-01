import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Njira",
    short_name: "Njira",
    description: "Parcels, manifests and tracking for cross-border carriers.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#f3f4f1",
    theme_color: "#1b2430",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
