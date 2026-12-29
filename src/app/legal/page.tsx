import PackagesHeader from "../packages/packages-header";
import PackagesFooter from "../packages/packages-footer";
import "../packages/packages-styles.css";

export const metadata = {
  title: "Legal & Policies - Zoujj",
  description:
    "Zoujj privacy policy, terms and conditions, refund policy, disclaimer and contact details.",
};

const SECTIONS = [
  { id: "privacy-policy", label: "Privacy Policy" },
  { id: "terms-and-conditions", label: "Terms & Conditions" },
  { id: "refund-policy", label: "Refund & Payment Policy" },
  { id: "disclaimer", label: "Disclaimer" },
  { id: "contact-us", label: "Contact Us" },
] as const;

export default function LegalPage() {
  return (
    <>
      <PackagesHeader />
      <main className="zj-pricing-catalog">
        <div className="zj-pricing-bannerWrap">
          <div className="zj-pricing-banner">
            <h1>Legal &amp; Policies</h1>
            <nav aria-label="Breadcrumb">
              <a href="https://zoujj.com/">Home</a>　›　Legal &amp; Policies
            </nav>
          </div>
        </div>

        <div className="zj-legal">
          <div className="zj-legal-layout">
            <aside className="zj-legal-nav" aria-label="Legal sections">
              <p className="zj-legal-navTitle">On this page</p>
              <ul>
                {SECTIONS.map((s) => (
                  <li key={s.id}>
                    <a href={`#${s.id}`}>{s.label}</a>
                  </li>
                ))}
              </ul>
            </aside>

            <div className="zj-legal-content">
              <p className="zj-legal-updated">Last updated: 17 December 2026</p>
              <p className="zj-legal-intro">
                Zoujj is a serious matrimonial and matchmaking platform for families and
                individuals in Pakistan. By creating a profile, choosing a package, paying an
                entry fee, or using any Zoujj service, you agree to the policies below. Please
                read them carefully before proceeding.
              </p>

              <section id="privacy-policy" className="zj-legal-section">
                <h2>Privacy Policy</h2>
                <p>
                  Zoujj respects your privacy. We collect only the information you provide while
                  registering or using our services: your name, contact details, family and
                  personal profile details, partner preferences, photographs, verification details,
                  and payment confirmations.
                </p>
                <h3>How we use your information</h3>
                <ul>
                  <li>To create, review, and verify your matrimonial profile.</li>
                  <li>To suggest suitable matches and coordinate introductions with consent.</li>
                  <li>To schedule home visits, field verification, meetings, and events.</li>
                  <li>To confirm payments and provide customer support.</li>
                  <li>To keep the platform safe from fraud, misuse, and fake profiles.</li>
                </ul>
                <h3>What other members can see</h3>
                <p>
                  Your profile is shown to relevant members for matchmaking purposes. Your mobile
                  number and email address are kept private and are not shown publicly. Contact
                  details are shared only with your consent or as part of the matchmaking process.
                </p>
                <h3>Sharing and security</h3>
                <p>
                  We do not sell your personal data. Access is limited to authorised Zoujj team
                  members and trusted service providers (such as hosting, database, and payment
                  services) who help us operate the platform. We use reasonable security measures,
                  but no online system is completely risk-free.
                </p>
                <h3>Your choices</h3>
                <p>
                  You may request access to, correction of, or deletion of your profile and
                  personal data by contacting us at{" "}
                  <a href="mailto:contact@zoujj.com">contact@zoujj.com</a>. We may retain certain
                  records where required by law or for legitimate payment and safety purposes.
                </p>
              </section>

              <section id="terms-and-conditions" className="zj-legal-section">
                <h2>Terms &amp; Conditions</h2>
                <h3>1. The service</h3>
                <p>
                  Zoujj provides matchmaking introductions and related support services. Zoujj is
                  strictly for serious marriage proposals and is not a dating app. Zoujj does not
                  guarantee a match, engagement, or marriage, and does not replace the decision of
                  you and your family.
                </p>
                <h3>2. Eligibility and accurate information</h3>
                <p>
                  You must be at least 18 years old or of legal marriageable age in Pakistan, and
                  the information, photographs, and family details you submit must be true and
                  accurate. Profiles may be reviewed, approved, rejected, edited, or suspended if
                  information is found false, misleading, or inappropriate.
                </p>
                <h3>3. Packages and payments</h3>
                <p>
                  Package prices, advance payments, remaining amounts, entry fees, and add-on
                  services are listed on our Packages page. The advance payment is non-refundable.
                  The remaining package amount is payable only when a match is confirmed (Rishta
                  Tay Hone Par). Event entry fees are per person and vary by event. Payment
                  verification may take 24 to 48 hours.
                </p>
                <h3>4. Meetings and family responsibility</h3>
                <p>
                  Unless expressly included in a premium package, scheduling and physical meetings
                  are managed by both families directly. Families and members are responsible for
                  their own due diligence, background checks, and final decisions before agreeing
                  to any proposal or marriage.
                </p>
                <h3>5. Acceptable use</h3>
                <p>
                  You may not misuse the platform, harass or defraud any member, share another
                  person&apos;s profile or photographs without consent, create fake profiles, or
                  use Zoujj for any unlawful purpose. Violation may result in immediate suspension
                  or removal.
                </p>
                <h3>6. Limitation of liability</h3>
                <p>
                  Zoujj acts as a matchmaking platform and is not a party to any marriage, financial
                  arrangement, or private agreement between members and families. To the maximum
                  extent permitted by law, Zoujj is not liable for losses, disputes, or decisions
                  arising from any introduction or meeting.
                </p>
                <h3>7. Changes and governing law</h3>
                <p>
                  Zoujj may update these Terms and Conditions when needed. The updated version will
                  be posted on this page. These terms are governed by the laws of Pakistan, and any
                  disputes are subject to the courts of Lahore.
                </p>
              </section>

              <section id="refund-policy" className="zj-legal-section">
                <h2>Refund &amp; Payment Policy</h2>
                <ul>
                  <li>
                    <strong>Package advance:</strong> Non-refundable once paid and the matchmaking
                    process begins, because consultant time and resources are reserved.
                  </li>
                  <li>
                    <strong>Remaining amount:</strong> Payable only after a match is confirmed
                    (Rishta Tay Hone Par) and not charged at the beginning.
                  </li>
                  <li>
                    <strong>Field verification and add-ons:</strong> Non-refundable once the visit
                    or service has been arranged or completed.
                  </li>
                  <li>
                    <strong>Event entry fees:</strong> Generally non-refundable. If Zoujj cancels
                    or reschedules an event, we will offer a transfer to the new date or a refund
                    as appropriate.
                  </li>
                  <li>
                    <strong>Duplicate or erroneous payments:</strong> Contact us with your payment
                    proof and profile details. Verified duplicate or technical payments will be
                    refunded to the original payment method within 7 to 14 working days after
                    approval.
                  </li>
                </ul>
                <p>
                  To request help with a payment, email{" "}
                  <a href="mailto:contact@zoujj.com">contact@zoujj.com</a> or use the Contact Us
                  section below.
                </p>
              </section>

              <section id="disclaimer" className="zj-legal-section">
                <h2>Disclaimer</h2>
                <p>
                  Zoujj provides matchmaking introductions, profile screening, and optional
                  verification services. Profile details, photographs, income, family background,
                  and other information are supplied by members. While we review profiles, Zoujj
                  does not guarantee the accuracy of every detail and does not conduct criminal,
                  financial, medical, or legal investigations unless a specific verification
                  service is purchased.
                </p>
                <p>
                  Any information on this website is for general guidance and does not constitute
                  legal, financial, or religious advice. Members and their families should make
                  their own independent enquiries and decisions before proceeding with any
                  marriage proposal.
                </p>
              </section>

              <section id="contact-us" className="zj-legal-section">
                <h2>Contact Us</h2>
                <p>
                  For privacy requests, payment questions, profile corrections, legal questions,
                  or support, please contact us:
                </p>
                <ul>
                  <li>
                    Email: <a href="mailto:contact@zoujj.com">contact@zoujj.com</a>
                  </li>
                  <li>
                    WhatsApp:{" "}
                    <a href="https://wa.me/923334685684" target="_blank" rel="noopener noreferrer">
                      +92 333 4685684
                    </a>
                  </li>
                  <li>
                    Website:{" "}
                    <a href="https://zoujj.com/contact/" target="_blank" rel="noopener noreferrer">
                      zoujj.com/contact
                    </a>
                  </li>
                </ul>
              </section>
            </div>
          </div>
        </div>
      </main>
      <PackagesFooter />
    </>
  );
}
