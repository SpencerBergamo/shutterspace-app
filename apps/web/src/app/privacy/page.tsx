import type { Metadata } from "next";
import { PageIntro } from "@/components/PageIntro";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "How Shutterspace collects, uses, and protects your information.",
};

// Text copied verbatim from the previous shutterspace.app site. Edit the
// wording here only with legal review.
export default function PrivacyPage() {
  return (
    <>
      <PageIntro title="Privacy policy">
        <p>Effective Date: August 1, 2024</p>
      </PageIntro>
      <div className="container prose" style={{ paddingBottom: "clamp(4rem, 9vw, 6.5rem)" }}>
        <p>Shutterspace (&quot;we,&quot; &quot;us,&quot; or &quot;our&quot;) respects your privacy and is committed to protecting your personal information. This Privacy Policy explains how we collect, use, and share information about you when you use our mobile application (the &quot;App&quot;).</p>
        <h2>1. Information We Collect</h2>
        <ol>
        <li><strong>Personal Information: </strong>We may collect personal information, such as your name, email address, and profile picture when you register for an account.</li>
        <li><strong>Usage Information: </strong>We collect information about your use of the App, including the photos you upload, interactions with other users, and preferences.</li>
        </ol>
        <h2>2. How We Use Information</h2>
        <ul>
        <li>Provide, maintain, and improve the App</li>
        <li>Communicate with you about your account and provide customer support and product updates.</li>
        <li>Monitor and analyze trends, usage, and activities in connection with the App.</li>
        <li>Personalize and improve the App and provide content or features that match your interests.</li>
        <li>Marketing: We may use your personal information to contact you with newsletters, marketing or promotional materials and other information that may be of interest to you.</li>
        <li>Advertisements for Free Users: Advertisements within the app are based on your interests and involve using identifiers assigned by Apple on iOS and Google and Android.</li>
        </ul>
        <h2>3. Sharing Information</h2>
        <p>We may share your information with third parties in the following circumstances:</p>
        <ul>
        <li>With your consent or at your direction.</li>
        <li>With service providers who perform services on our behalf.</li>
        <li>In response to a request for information if we believe disclosure is in accordance with any applicable law, regulation, or legal process.</li>
        <li>If we believe your actions are inconsistent with our user agreements or policies, or to protect the rights, property, and safety of the Company or others.</li>
        </ul>
        <h2>4. Data Security</h2>
        <p>We implement appropriate security measures to protect your information from unauthorized access, disclosure, alteration, or destruction. However, no data transmission over the internet or electronic storage is completely secure, so we cannot guarantee the absolute security of your information.</p>
        <p>When we generate QR codes or links to add members to Albums, we only share these with the user and device that requested them. You choose who to share it with from there.</p>
        <p>Note that SSO information is controlled and accessed by the relevant SSO provider, such as Google, Microsoft, or Apple. Please refer to the privacy policies of these platforms for more information about how they operate their SSO.</p>
        <h2>5. Google Analytics</h2>
        <p>We may use Google Analytics to improve the site and App. We do not combine the information collected through the use of Google Analytics with personally identifiable information. Please refer to <a href="https://policies.google.com/privacy">Google&#x27;s Privacy Policy</a> for more information. You may also choose to download the <a href="https://support.google.com/analytics/answer/181881">Google Analytics opt-out browser add-on</a>.</p>
        <h2>6. Your Rights</h2>
        <p>You have the right to access, correct, or delete your account information at any time by logging into your account and going to the settings page. You can also delete your account through the App.</p>
        <h2>7. Changes to This Privacy Policy</h2>
        <p>We may update this Privacy Policy from time to time. If we make material changes, we will notify you by email or through the App. Your continued use of the App after such changes will constitute your acknowledgement of the modified Privacy Policy.</p>
        <h2>8. Contact Us</h2>
        <p>If you have any questions about this Privacy Policy, please contact us at <a href="mailto:support@bbtechnologies.org">support@bbtechnologies.org</a></p>
      </div>
    </>
  );
}
