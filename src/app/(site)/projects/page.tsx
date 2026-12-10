import { Fragment } from "react";
import { ArrowIcon } from "@/components/ArrowIcon";
import { SiteChrome } from "@/components/SiteChrome";
import { content } from "@/content";
import { resolveLink } from "@/content/links";
import { pageMetadata } from "@/content/metadata";
import { Accented, wholeAccent } from "@/content/rich";
import styles from "./projects.module.css";

// /projects: every brand from the CMS's "All projects" list, by market.
// Linked from "View all projects" on the homepage and in the footer.

const { clients, site, contact } = content;

export const metadata = pageMetadata({
  path: "/projects",
  title: `${clients.marker} — ${site.fullName}`,
  description: clients.seoDescription,
});

/** "https://www.example.co.uk/" → "example.co.uk" */
const domain = (href: string) => href.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");

/** A page within a site ("…/the-mangifera/") rather than a site's home. */
const isSubpage = (href: string) => /^https?:\/\/[^/]+\/[^/?#]/.test(href);

/**
 * Link text for one store. A labelled page within a site (a resort on its
 * group's site) reads as its name; otherwise the domain, after a short market
 * label for brands with several stores ("UK muckbootcompany.co.uk").
 */
function SiteText({ label, href }: { label: string; href: string }) {
  if (label && isSubpage(href)) return label;
  return (
    <>
      {label && <span className={styles.siteLabel}>{label}</span>}
      {domain(href)}
    </>
  );
}

export default function ProjectsPage() {
  const email = resolveLink("site:email", site);
  const resume = resolveLink("site:resume", site);
  const booking = site.booking.trim() ? resolveLink("site:booking", site) : null;
  const total = clients.groups.reduce((n, g) => n + g.clients.length, 0);

  return (
    <SiteChrome>
      <div className={styles.page}>
        <header className={styles.intro}>
          <p className={styles.marker}>{clients.marker}</p>
          <h1 className={styles.title}>
            {clients.title.map((line, i) => {
              const whole = wholeAccent(line);
              return (
                <Fragment key={i}>
                  <span className={`${styles.line} ${whole ? styles.accent : ""}`}>
                    {whole ?? <Accented text={line} className={styles.accent} />}
                  </span>
                  {i < clients.title.length - 1 && " "}
                </Fragment>
              );
            })}
          </h1>
          <p className={styles.lead}>{clients.intro}</p>
          <p className={styles.count}>
            {total} brands · {clients.groups.length} markets
          </p>
        </header>

        {clients.groups.map((group, g) => (
          <section key={g} className={styles.market} aria-labelledby={`market-${g}`}>
            <h2 id={`market-${g}`} className={styles.region}>
              {group.region}
              <span className={styles.regionCount}>{group.clients.length}</span>
            </h2>
            <ul className={styles.grid}>
              {group.clients.map((client, c) => {
                const sites = client.sites.filter((s) => s.href.trim());
                return (
                  <li key={c} className={styles.card}>
                    <h3 className={styles.name}>{client.name}</h3>
                    {sites.length > 0 && (
                      <ul className={styles.sites}>
                        {sites.map((s, i) => (
                          <li key={i}>
                            <a href={s.href} target="_blank" rel="noreferrer" className={styles.site}>
                              <SiteText label={s.label} href={s.href} />
                              <span className={styles.siteArrow} aria-hidden="true">
                                <ArrowIcon size={14} />
                              </span>
                              <span className="visually-hidden"> (opens in a new tab)</span>
                            </a>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}

        <section className={styles.closing} aria-labelledby="projects-closing">
          <h2 id="projects-closing" className={styles.closingTitle}>
            {clients.closing}
          </h2>
          {booking && <p className={styles.closingNote}>{contact.bookingNote}</p>}
          <div className={styles.actions}>
            {booking && (
              <a href={booking.href} target="_blank" rel="noreferrer" className={styles.primary}>
                {contact.bookingLabel}
                <span className="visually-hidden"> (opens Google Calendar in a new tab)</span>
              </a>
            )}
            <a href={email.href} className={booking ? styles.secondary : styles.primary}>
              {contact.emailLabel}
            </a>
            <a href={resume.href} download={resume.download} className={styles.secondary}>
              {contact.resumeLabel}
            </a>
          </div>
        </section>
      </div>
    </SiteChrome>
  );
}
