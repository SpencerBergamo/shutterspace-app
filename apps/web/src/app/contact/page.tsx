import type { Metadata } from "next";
import Link from "next/link";
import { ContactForm } from "@/components/ContactForm";
import { PageIntro } from "@/components/PageIntro";
import { site } from "@/lib/site";
import styles from "./contact.module.css";

export const metadata: Metadata = {
  title: "Contact",
  description: "Get in touch with the Shutterspace team.",
};

export default function ContactPage() {
  return (
    <>
      <PageIntro title="Contact us">
        <p>
          Questions, bugs, or ideas, we read everything. You might find a
          quicker answer in the <Link href="/support">help center</Link>.
        </p>
      </PageIntro>

      <div className={`container ${styles.body}`}>
        <ContactForm />

        <dl className={styles.channels}>
          <div>
            <dt>General questions and feedback</dt>
            <dd>
              <a href={`mailto:${site.email.contact}`}>{site.email.contact}</a>
            </dd>
          </div>
          <div>
            <dt>Privacy, accounts, and legal</dt>
            <dd>
              <a href={`mailto:${site.email.support}`}>{site.email.support}</a>
            </dd>
          </div>
          <div>
            <dt>From the app</dt>
            <dd>Settings, then Contact Us</dd>
          </div>
        </dl>
      </div>
    </>
  );
}
