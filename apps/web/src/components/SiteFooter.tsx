import Link from "next/link";
import { site } from "@/lib/site";
import { LogoMark } from "./Logo";
import styles from "./SiteFooter.module.css";

const columns = [
  {
    heading: "Shutterspace",
    links: [
      { href: "/#how-it-works", label: "How it works" },
      { href: "/about", label: "About" },
      { href: "/#download", label: "Download" },
    ],
  },
  {
    heading: "Help",
    links: [
      { href: "/support", label: "Help center" },
      { href: "/contact", label: "Contact us" },
    ],
  },
  {
    heading: "Legal",
    links: [
      { href: "/privacy", label: "Privacy policy" },
      { href: "/terms", label: "Terms of service" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <div className={`container ${styles.top}`}>
        <div className={styles.brand}>
          <Link href="/" className={styles.wordmark}>
            <LogoMark className={styles.mark} />
            Shutterspace
          </Link>
          <p>{site.tagline}</p>
        </div>

        {columns.map((column) => (
          <nav key={column.heading} aria-label={column.heading} className={styles.column}>
            <h2>{column.heading}</h2>
            <ul>
              {column.links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href}>{link.label}</Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className={`container ${styles.bottom}`}>
        <p>
          © {new Date().getFullYear()} {site.company}. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
