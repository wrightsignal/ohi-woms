import type { MetadataRoute } from "next";

/** Lets techs "Add to Home Screen" so the app opens full-screen like a native app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "OHI Electric Work Orders",
    short_name: "OHI Jobs",
    description: "Service calls, projects and daily logs for OHI Electric",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      // Placeholder until OHI provides a logo. Add 192px and 512px PNGs in public/icons/.
      { src: "/favicon.ico", sizes: "any", type: "image/x-icon" },
    ],
  };
}
