import type { Metadata } from "next";
import { AppLinkFallback } from "@/components/AppLinkFallback";

export const metadata: Metadata = {
  title: "Add a friend on Shutterspace",
  description: "Someone shared their Shutterspace profile with you.",
  robots: { index: false },
};

export default function ShareProfilePage() {
  return (
    <AppLinkFallback title="Someone wants to connect">
      <p>
        Friends on Shutterspace can add each other to albums in one tap.
        Install the app on your phone, then open this link again to add them.
      </p>
    </AppLinkFallback>
  );
}
