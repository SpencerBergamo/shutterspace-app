export const site = {
  name: "Shutterspace",
  url: "https://shutterspace.app",
  tagline: "Shared albums for the people who were there.",
  description:
    "Shutterspace is a private, shared photo and video album app. Make an album for a trip, wedding, or night out, invite the people who were there, and keep every shot in one place.",
  company: "B&B Technologies",
  email: {
    contact: "contact@shutterspace.app",
    support: "support@bbtechnologies.org",
  },
  stores: {
    appStore: "https://apps.apple.com/us/app/shutterspace/id6504692941",
    googlePlay:
      "https://play.google.com/store/apps/details?id=org.bbtechnologies.shutterspace",
  },
} as const;

export const primaryNav = [
  { href: "/#how-it-works", label: "How it works" },
  { href: "/about", label: "About" },
  { href: "/support", label: "Help" },
  { href: "/contact", label: "Contact" },
] as const;
