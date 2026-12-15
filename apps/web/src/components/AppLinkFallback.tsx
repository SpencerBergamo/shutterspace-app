import Link from "next/link";
import type { ReactNode } from "react";
import { LogoMark } from "./Logo";
import { StoreButtons } from "./StoreButtons";
import styles from "./AppLinkFallback.module.css";

/**
 * Shown when an app link (/invite/…, /shareId/…) opens in a browser,
 * which happens when Shutterspace isn't installed on the device.
 */
export function AppLinkFallback({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className={`container ${styles.wrap}`}>
      <div className={styles.card}>
        <LogoMark className={styles.mark} />
        <h1>{title}</h1>
        <div className={styles.body}>{children}</div>
        <StoreButtons className={styles.buttons} />
        <p className={styles.small}>
          New to Shutterspace? <Link href="/">See how it works</Link>.
        </p>
      </div>
    </div>
  );
}
