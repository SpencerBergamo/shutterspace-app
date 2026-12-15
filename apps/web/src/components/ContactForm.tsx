"use client";

import { useState, type FormEvent } from "react";
import { site } from "@/lib/site";
import styles from "./ContactForm.module.css";

const topics = [
  "A question about the app",
  "Something isn't working",
  "Feedback or an idea",
  "My account or data",
  "Press or partnerships",
];

/**
 * Builds an email in the visitor's own mail app, matching the in-app
 * Contact Us screen. There is no server-side form handler yet.
 */
export function ContactForm() {
  const [opened, setOpened] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const topic = String(data.get("topic") ?? "");
    const message = String(data.get("message") ?? "").trim();
    const recipient = topic === "My account or data" ? site.email.support : site.email.contact;
    const href = `mailto:${recipient}?subject=${encodeURIComponent(`Shutterspace: ${topic}`)}&body=${encodeURIComponent(message)}`;
    window.location.href = href;
    setOpened(true);
  }

  return (
    <form className={styles.form} onSubmit={handleSubmit}>
      <div className={styles.field}>
        <label htmlFor="topic">What&apos;s it about?</label>
        <select id="topic" name="topic" defaultValue={topics[0]}>
          {topics.map((topic) => (
            <option key={topic}>{topic}</option>
          ))}
        </select>
      </div>

      <div className={styles.field}>
        <label htmlFor="message">Message</label>
        <textarea
          id="message"
          name="message"
          rows={7}
          required
          placeholder="If something isn't working, tell us what you tapped and what your phone is."
        />
      </div>

      <button type="submit" className="btn btn-solid">
        Open in my email app
      </button>
      <p className={styles.hint} role="status">
        {opened
          ? `Your email app should now have a draft ready to send. If nothing opened, email ${site.email.contact} directly.`
          : "This opens a draft in your email app, so you can send it from your own address."}
      </p>
    </form>
  );
}
