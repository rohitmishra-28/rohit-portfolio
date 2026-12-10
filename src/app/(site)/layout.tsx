import { asset } from "@/lib/base-path";
import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { MotionRoot } from "@/components/MotionRoot";
import { content, siteUrl } from "@/content";
import { pageMetadata } from "@/content/metadata";
import { manrope, yatraOne } from "@/lib/fonts";
import "../globals.css";

const { site } = content;

export const metadata: Metadata = {
  ...(siteUrl && { metadataBase: new URL(siteUrl) }),
  ...pageMetadata({ path: "/", title: site.seoTitle, description: site.seoDescription }),
  // Brand icons from the Figma logo system (171:2). favicon.ico (16/32/48,
  // dark tile) comes from src/app/favicon.ico via the file convention.
  icons: {
    icon: [{ url: asset("/icons/favicon-32.png"), sizes: "32x32", type: "image/png" }],
    apple: [{ url: asset("/icons/apple-touch-icon.png"), sizes: "180x180" }],
  },
  manifest: asset("/site.webmanifest"),
};

export const viewport: Viewport = {
  themeColor: "#f5ebdd",
};

// Runs before first paint: hands scroll restoration to MotionRoot (pinned
// sections change the page height after load), and lets CSS pre-hide the
// hero copy for its GSAP entrance, with an escape hatch 3s after the HTML is
// parsed. (Counting from here instead fired before first paint on slow phones:
// the copy showed, then the entrance hid it and faded it back in.)
const motionBootstrap = `(function(){var d=document.documentElement;if("scrollRestoration" in history)history.scrollRestoration="manual";if(matchMedia("(prefers-reduced-motion: reduce)").matches)return;d.classList.add("js-motion");function t(){setTimeout(function(){if(!d.classList.contains("hero-anim"))d.classList.add("anim-failed")},3000)}if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",t);else t()})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: the bootstrap script adds classes to <html>.
    <html lang="en" className={`${yatraOne.variable} ${manrope.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: motionBootstrap }} />
      </head>
      <body>
        <MotionRoot />
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        {/* Header, <main> and footer come from each page's SiteChrome. */}
        {children}
        {/* Recruiter chat widget (vanilla JS, public/chat-widget.js): loads in idle time so it stays off the critical path. */}
        <Script src={asset("/chat-widget.js")} strategy="lazyOnload" />
      </body>
    </html>
  );
}
