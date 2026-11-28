import type { MetadataRoute } from "next";

// Served at /manifest.webmanifest. "Add to Home Screen" then opens the app full
// screen without browser toolbars, so the tab bar always sits at the screen edge.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Sprout Life",
    short_name: "Sprout",
    start_url: "/today",
    scope: "/",
    display: "standalone",
    background_color: "#f4f0e8",
    theme_color: "#f4f0e8",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
