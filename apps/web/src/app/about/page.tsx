import type { Metadata } from "next";
import Link from "next/link";
import { PageIntro } from "@/components/PageIntro";
import { StoreButtons } from "@/components/StoreButtons";
import { site } from "@/lib/site";
import styles from "./about.module.css";

export const metadata: Metadata = {
  title: "About",
  description:
    "Why we built Shutterspace, a private shared album app for the people who were there.",
};

export default function AboutPage() {
  return (
    <>
      <PageIntro title="The photos are on everyone else's phone.">
        <p>
          That&apos;s the problem Shutterspace exists to fix. After a wedding, a
          trip, or a birthday dinner, the best pictures are spread across a
          dozen camera rolls and a group chat that compresses them.
        </p>
      </PageIntro>

      <div className={`container ${styles.body}`}>
        <div className="prose">
          <h2>One album per moment</h2>
          <p>
            Shutterspace gives each occasion its own album. The person who
            makes it is the host, and anyone they invite can add photos and
            videos at full quality, then like and comment on what everyone
            else added.
          </p>
          <p>
            Albums can carry the dates and place of an event. A week after it
            ends, the album closes to new uploads and becomes a keepsake you
            can come back to.
          </p>

          <h2>Private on purpose</h2>
          <p>
            Shutterspace isn&apos;t a social network. There&apos;s no public
            feed, no follower count, and no way to search for someone by name.
            You join an album because someone who was there invited you, and
            you add friends by sharing your own link with them.
          </p>
          <p>
            What you upload stays yours. You can delete your own photos and
            videos at any time, and hosts and moderators can tidy up an album
            without anyone handing over control of their whole library.
          </p>

          <h2>Who makes it</h2>
          <p>
            Shutterspace is built and run by {site.company}. It&apos;s
            available on iPhone and Android, and the website is where
            you&apos;ll find help, our policies, and a way to reach us.
          </p>
          <p>
            Questions or ideas? <Link href="/contact">Get in touch</Link>.
          </p>
        </div>

        <aside className={styles.aside} aria-label="Download">
          <h2>Try it at your next get-together</h2>
          <p>Free on iPhone and Android, with no storage limit.</p>
          <StoreButtons />
        </aside>
      </div>
    </>
  );
}
