import type { Metadata } from "next";
import { AppLinkFallback } from "@/components/AppLinkFallback";

export const metadata: Metadata = {
  title: "You're invited to an album",
  description: "Someone invited you to a shared album on Shutterspace.",
  robots: { index: false },
};

export default function InvitePage() {
  return (
    <AppLinkFallback title="You've been invited to an album">
      <p>
        Shared albums open in the Shutterspace app. Install it on your phone,
        then open this invite link again to join.
      </p>
    </AppLinkFallback>
  );
}
