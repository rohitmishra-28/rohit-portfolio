import { SiteChrome } from "@/components/SiteChrome";
import { content } from "@/content";
import { mailtoHref } from "@/content/links";
import { pageMetadata } from "@/content/metadata";
import styles from "./privacy.module.css";

// /privacy: what the site collects. Linked from the footer and from the
// Google sign-in screen of the booking Worker (workers/booking).

const { site } = content;
const updated = "10 December 2026";

export const metadata = pageMetadata({
  path: "/privacy",
  title: `Privacy — ${site.fullName}`,
  description: `How ${site.fullName}’s portfolio handles the details you share when you book a call or use the chat assistant.`,
});

export default function PrivacyPage() {
  return (
    <SiteChrome>
      <article className={styles.page}>
        <p className={styles.marker}>Privacy</p>
        <h1 className={styles.title}>Your details, kept simple.</h1>
        <p className={styles.lead}>
          This is a personal portfolio. It has no analytics, no advertising and no tracking cookies. The only
          personal details it handles are the ones you choose to share.
        </p>
        <p className={styles.updated}>Last updated {updated}</p>

        <h2>Booking an intro call</h2>
        <p>
          When you book a call, you give your name, email address, what you’d like to discuss and, if you like,
          your company or website. They are used to create the meeting in my Google Calendar, with a Google Meet
          link, and Google emails you the invitation. They stay in my calendar so I can prepare for and follow up
          on our conversation, and aren’t used for anything else.
        </p>
        <p>
          The booking runs through a small service on Cloudflare that reads only when I’m busy (not what my other
          events are) and creates the meeting. It keeps no copy of your details.
        </p>

        <h2>The chat assistant</h2>
        <p>
          Messages you type, and voice if you start a call, are sent through Cloudflare to Google’s Gemini service
          to generate replies about my work. Please don’t share anything sensitive there. The site itself doesn’t
          store your conversations.
        </p>

        <h2>Email</h2>
        <p>If you email me, I use your message only to reply and keep it in my inbox like any other email.</p>

        <h2>Services involved</h2>
        <ul>
          <li>GitHub Pages hosts the site, and may log visits, such as IP addresses, for security.</li>
          <li>Cloudflare runs the booking and chat services.</li>
          <li>Google provides the calendar, Meet and Gemini.</li>
        </ul>

        <h2>Your choices</h2>
        <p>
          To change or cancel a booking, use the links in your calendar invitation or reply to it. To have your
          details deleted, or for any question about this page, email{" "}
          <a href={mailtoHref(site)}>{site.email}</a>.
        </p>
      </article>
    </SiteChrome>
  );
}
