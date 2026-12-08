import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin/",
        "/account/",
        "/seller/",
        "/api/",
        "/checkout/",
        "/cart/",
      ],
    },
    sitemap: "https://erikmarket.ir/sitemap.xml",
    host: "https://erikmarket.ir",
  };
}
