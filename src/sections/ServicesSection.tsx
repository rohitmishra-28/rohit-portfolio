import { Fragment } from "react";
import { AnimatedSection } from "@/components/AnimatedSection";
import { BookCallButton } from "@/components/booking/BookCallButton";
import { Accented } from "@/content/rich";
import type { ServicesContent, SiteContent } from "@/content/types";
import styles from "./ServicesSection.module.css";

// 04 — Services: what a client can hire Rohit for, then the toolkit behind it.
// Text-led on purpose: a numbered list beside a heading that stays in view
// on desktop. Timeline in src/animations/services.ts.
export function ServicesSection({ content, site }: { content: ServicesContent; site: SiteContent }) {
  const bookingApi = site.bookingApi.trim();

  return (
    <AnimatedSection id="services" animation="services" className={styles.services} ariaLabelledby="services-title">
      <div className={styles.inner}>
        <div className={styles.aside}>
          <div className={styles.sticky}>
            <p data-anim="marker" className={styles.marker}>
              <span className={styles.number}>{content.number}</span>
              {content.marker}
            </p>
            <h2 id="services-title" className={styles.title}>
              {content.title.map((line, i) => (
                <Fragment key={i}>
                  <span data-anim="mask" className={i === 1 ? `${styles.line} ${styles.subline}` : styles.line}>
                    <span>
                      <Accented text={line} />
                    </span>
                  </span>
                  {i < content.title.length - 1 && " "}
                </Fragment>
              ))}
            </h2>
            <p data-anim="intro" className={styles.intro}>
              {content.intro}
            </p>
            <div data-anim="cta" className={styles.cta}>
              <p className={styles.ctaNote}>{content.ctaNote}</p>
              {bookingApi ? (
                <BookCallButton api={bookingApi} label={content.ctaLabel} email={site.email} className={styles.ctaButton}>
                  <span className={styles.ctaArrow} aria-hidden="true">
                    →
                  </span>
                </BookCallButton>
              ) : (
                <a href="#contact" className={styles.ctaButton}>
                  Get in touch
                  <span className={styles.ctaArrow} aria-hidden="true">
                    →
                  </span>
                </a>
              )}
            </div>
          </div>
        </div>

        <ol className={styles.list}>
          {content.items.map((item, i) => (
            <li key={i} data-anim="service" className={styles.item}>
              <span className={styles.index} aria-hidden="true">
                {String(i + 1).padStart(2, "0")}
              </span>
              <div>
                <h3 className={styles.itemTitle}>{item.title}</h3>
                <p className={styles.itemBody}>{item.body}</p>
              </div>
            </li>
          ))}
        </ol>

        <div data-anim="toolkit" className={styles.toolkit}>
          <h3 className={styles.toolkitLabel}>{content.toolkitLabel}</h3>
          <dl className={styles.groups}>
            {content.toolkit.map((group, i) => (
              <div key={i} className={styles.group}>
                <dt className={styles.groupName}>{group.group}</dt>
                <dd className={styles.tools}>
                  <ul>
                    {group.items
                      .split("·")
                      .map((tool) => tool.trim())
                      .filter(Boolean)
                      .map((tool) => (
                        <li key={tool} className={styles.tool}>
                          {tool}
                        </li>
                      ))}
                  </ul>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </AnimatedSection>
  );
}
