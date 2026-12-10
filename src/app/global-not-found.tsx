import type { Metadata } from "next";
import { Logo } from "@/components/Logo";
import { content } from "@/content";
import { resolveLink } from "@/content/links";
import { asset } from "@/lib/base-path";
import { manrope, yatraOne } from "@/lib/fonts";
import styles from "./not-found.module.css";
import "./globals.css";

// The 404 page for any URL that matches no route (GitHub Pages serves it as
// 404.html). A global-not-found rather than not-found.tsx because the site,
// CMS and preview each have their own root layout, so there's no single
// layout to render a 404 inside. It bypasses layouts, hence the own <html>,
// fonts and styles. Next adds the noindex tag itself.

const { site } = content;

export const metadata: Metadata = {
  title: `Page not found — ${site.fullName}`,
  description: site.seoDescription,
};

export default function GlobalNotFound() {
  const email = resolveLink("site:email", site);

  return (
    <html lang="en" className={`${yatraOne.variable} ${manrope.variable}`}>
      <body>
        <main className={styles.page}>
          <a href={asset("/")} className={styles.brand} aria-label={`${site.name} — home`}>
            <Logo name={site.name} />
          </a>
          <p className={styles.code}>404</p>
          <h1 className={styles.title}>This page took a different path.</h1>
          <p className={styles.copy}>
            The page you’re looking for has moved or never existed. Here’s where to go instead:
          </p>
          <ul className={styles.links}>
            <li>
              <a href={asset("/")} className={styles.primary}>
                Back to the homepage
              </a>
            </li>
            <li>
              <a href={asset("/projects")} className={styles.secondary}>
                {content.footer.viewAllLabel}
              </a>
            </li>
            <li>
              <a href={email.href} className={styles.secondary}>
                {content.contact.emailLabel}
              </a>
            </li>
          </ul>
        </main>
      </body>
    </html>
  );
}
