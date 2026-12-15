import Link from "next/link";
import { PageIntro } from "@/components/PageIntro";

export default function NotFound() {
  return (
    <div style={{ paddingBottom: "clamp(4rem, 9vw, 6.5rem)" }}>
      <PageIntro title="This page doesn't exist">
        <p>The link may be old or mistyped. Try the home page, or look for an answer in the help center.</p>
      </PageIntro>
      <div className="container" style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem" }}>
        <Link href="/" className="btn btn-solid">
          Go to the home page
        </Link>
        <Link href="/support" className="btn btn-outline">
          Open the help center
        </Link>
      </div>
    </div>
  );
}
