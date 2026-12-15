import type { ReactNode } from "react";
import styles from "./PageIntro.module.css";

export function PageIntro({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className={`container ${styles.intro}`}>
      <h1>{title}</h1>
      {children ? <div className={styles.lede}>{children}</div> : null}
    </div>
  );
}
