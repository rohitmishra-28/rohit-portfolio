import type { ReactNode } from "react";
import { content } from "@/content";
import { asset } from "@/lib/base-path";
import { SiteFooter } from "./SiteFooter";
import { SiteHeader } from "./SiteHeader";

const { site } = content;

/**
 * Header, <main> and footer around a page's content. Each page renders it
 * rather than the layout, because the menu's section links ("#work") need to
 * know whether they're already on the homepage: elsewhere they point back to
 * it ("/#work").
 */
export function SiteChrome({ homepage = false, children }: { homepage?: boolean; children: ReactNode }) {
  const home = homepage ? "" : asset("/");
  return (
    <>
      <SiteHeader name={site.name} nav={site.nav} home={home} />
      <main id="main">{children}</main>
      <SiteFooter content={content.footer} site={site} projects={content.work.projects} home={home} />
    </>
  );
}
