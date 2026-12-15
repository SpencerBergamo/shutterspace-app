import type { Metadata } from "next";
import Link from "next/link";
import { PageIntro } from "@/components/PageIntro";
import { site } from "@/lib/site";
import styles from "./support.module.css";

export const metadata: Metadata = {
  title: "Help center",
  description:
    "Answers to common questions about Shutterspace albums, invites, roles, storage, and your account.",
};

type Faq = { q: string; a: React.ReactNode };

const groups: { heading: string; items: Faq[] }[] = [
  {
    heading: "Albums",
    items: [
      {
        q: "Who can see the photos in an album?",
        a: "Only the people in that album: the host and everyone who has joined. Albums never appear in a public feed or search.",
      },
      {
        q: "What happens when an event ends?",
        a: "If an album has event dates, it stays open for uploads for a week after the end date so late photos can still come in. After that it's archived: nobody can add new photos, but everyone can still view them, like and comment, and delete their own uploads.",
      },
      {
        q: "What happens if the host deletes an album?",
        a: "Only the host can delete an album. It disappears for everyone right away and is permanently erased, along with its photos and videos, 30 days later.",
      },
    ],
  },
  {
    heading: "Inviting people",
    items: [
      {
        q: "How do I invite someone to an album?",
        a: "From the album, share an invite link or show the QR code. You can also add people who are already your friends in Shutterspace directly.",
      },
      {
        q: "Can members invite other people?",
        a: "Hosts and moderators can always invite people. Whether members can invite too is a setting on each album, which the host or a moderator can change.",
      },
      {
        q: "How do I add a friend?",
        a: "Share your profile link from Settings. There's no search by name, so a link from you is the only way someone can add you.",
      },
    ],
  },
  {
    heading: "Roles",
    items: [
      {
        q: "What's the difference between a host, a moderator, and a member?",
        a: (
          <>
            Everyone can add photos and videos, like, and comment. Moderators
            can also edit the album&apos;s details and remove other
            people&apos;s posts, except the host&apos;s. Only the host can
            delete the album. See the{" "}
            <Link href="/#how-it-works">full comparison</Link> on the home
            page.
          </>
        ),
      },
      {
        q: "Can I delete something I posted?",
        a: "Yes, any time, even after the album is archived. Deleting is immediate and permanent: the photo or video is removed from the album and from our storage.",
      },
    ],
  },
  {
    heading: "Storage and account",
    items: [
      {
        q: "How much storage do I get?",
        a: "Every account includes 5 GB. It counts the photos and videos you upload across all of your albums, and deleting something frees that space again.",
      },
      {
        q: "How do I sign in?",
        a: "You can sign in with Apple, with Google, or with an email address and password.",
      },
      {
        q: "How do I delete my account?",
        a: (
          <>
            Email <a href={`mailto:${site.email.support}?subject=Delete%20my%20account`}>{site.email.support}</a>{" "}
            from the address you signed up with and we&apos;ll delete your
            account and the photos and videos you uploaded.
          </>
        ),
      },
    ],
  },
];

export default function SupportPage() {
  return (
    <>
      <PageIntro title="Help center">
        <p>
          Quick answers about albums, invites, and your account. Can&apos;t find
          what you need? <Link href="/contact">Contact us</Link>.
        </p>
      </PageIntro>

      <div className={`container ${styles.body}`}>
        {groups.map((group) => (
          <section key={group.heading} className={styles.group} aria-labelledby={slug(group.heading)}>
            <h2 id={slug(group.heading)}>{group.heading}</h2>
            <div>
              {group.items.map((item) => (
                <details key={item.q} className={styles.item}>
                  <summary>{item.q}</summary>
                  <div className={styles.answer}>{item.a}</div>
                </details>
              ))}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}

function slug(text: string) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}
