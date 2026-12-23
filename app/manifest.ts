import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Omni AI",
    short_name: "Omni AI",
    description: "One workspace for chatting with multiple AI models.",
    start_url: "/",
    display: "standalone",
    background_color: "#090a12",
    theme_color: "#090a12",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }
    ]
  };
}
