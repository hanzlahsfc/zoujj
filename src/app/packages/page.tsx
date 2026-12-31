import PackagesHeader from "./packages-header";
import PackagesFooter from "./packages-footer";
import "./packages-styles.css";

export default function PackagesPage() {
  return (
    <>
    <PackagesHeader />
    <main className="zj-pricing-catalog">
      <div className="zj-pricing-bannerWrap">
        <div className="zj-pricing-banner">
          <h1>Pricing Plan</h1>
          <nav aria-label="Breadcrumb">
            <a href="https://zoujj.com/">Home</a>　›　Pricing Plan
          </nav>
        </div>
      </div>

      <div className="zj-pricing-pricing">
        <section className="zj-pricing-group" id="self-service-package">
          <header className="zj-pricing-heading">
            <h2>Self-Service Option</h2>
            <p>
              Choose this optional one-time plan, or continue to one of the three paid coordination packages below.
            </p>
          </header>
          <div className="zj-pricing-grid">
            <article className="zj-pricing-card">
              <p className="zj-pricing-price">
                Rs. 1,000 <small>One-time payment</small>
              </p>
              <ul>
                <li>Create and manage your own profile</li>
                <li>Send unlimited contact requests after payment approval</li>
                <li>Phone numbers are shared when a request is accepted</li>
                <li>Existing photo blur and profile privacy stay in place</li>
              </ul>
              <p className="zj-pricing-note">
                Self-service members manage profiles and conversations themselves. ZOUJJ does not call, message, verify, or coordinate these matches, and is not responsible for their profile information or conversations.
              </p>
              <a
                href="/lounge/packages?plan=1"
                aria-label="Choose Self-Service, one-time payment of Rs. 1,000"
                className="zj-pricing-choose"
              >
                Choose Self-Service
              </a>
            </article>
          </div>
        </section>

        {/* Managed Packages */}
        <section className="zj-pricing-group" id="managed-packages">
          <header className="zj-pricing-heading">
            <h2>Personal Matchmaking Plans (Lahore Only)</h2>
            <p>
              Currently available in Lahore only. Choose a package to get started with a
              non-refundable advance, and pay the remaining balance upon match confirmation.
            </p>
          </header>
          <div className="zj-pricing-grid">
            {/* 25,000 Package */}
            <article className="zj-pricing-card">
              <p className="zj-pricing-price">
                Rs. 25,000 <small>Total Package Price</small>
              </p>
              <div className="zj-pricing-terms">
                <div className="zj-pricing-term">
                  <p className="zj-pricing-termLabel">Advance Payment (Non-Refundable)</p>
                  <p className="zj-pricing-termValue">PKR 10,000</p>
                </div>
                <div className="zj-pricing-term">
                  <p className="zj-pricing-termLabel">Remaining</p>
                  <p className="zj-pricing-termNote">
                    Payable upon match confirmation (Rishta Tay Hone Par)
                  </p>
                  <p className="zj-pricing-termValue">PKR 15,000</p>
                </div>
              </div>
              <a
                href="/lounge/packages?plan=7"
                aria-label="Choose 25,000 Package, Rs. 25,000"
                className="zj-pricing-choose"
              >
                Choose
              </a>
              <hr />
              <h4>Services Included</h4>
              <ul>
                <li>1 Initial in-home family &amp; lifestyle assessment visit</li>
                <li>High-quality curated profile recommendations matching your requirements</li>
                <li>Profile screening and basic quality filtering</li>
                <li>Controlled match access (families connect directly after mutual interest)</li>
                <li>Basic consultation and guidance support</li>
              </ul>
              <p className="zj-pricing-note">
                (Note: One initial in-home assessment visit is included. The rest of the meeting
                scheduling, venues, and physical meetings will be managed by both families
                themselves.)
              </p>
            </article>

            {/* 50,000 Package */}
            <article className="zj-pricing-featured">
              <span className="zj-pricing-badge">Popular Choice</span>
              <p className="zj-pricing-price">
                Rs. 50,000 <small>Total Package Price</small>
              </p>
              <div className="zj-pricing-terms">
                <div className="zj-pricing-term">
                  <p className="zj-pricing-termLabel">Advance Payment (Non-Refundable)</p>
                  <p className="zj-pricing-termValue">PKR 20,000</p>
                </div>
                <div className="zj-pricing-term">
                  <p className="zj-pricing-termLabel">Remaining</p>
                  <p className="zj-pricing-termNote">
                    Payable upon match confirmation (Rishta Tay Hone Par)
                  </p>
                  <p className="zj-pricing-termValue">PKR 30,000</p>
                </div>
              </div>
              <a
                href="/lounge/packages?plan=8"
                aria-label="Choose 50,000 Package, Rs. 50,000"
                className="zj-pricing-choose"
              >
                Choose
              </a>
              <hr />
              <h4>Services Included</h4>
              <ul>
                <li>1 Initial in-home family &amp; lifestyle assessment visit</li>
                <li>Priority profile search and tailored shortlisting based on your preferences</li>
                <li>Complete phone coordination and mutual interest confirmation with both families</li>
                <li>Meeting scheduling and time/venue coordination between matched families</li>
                <li>Post-meeting feedback follow-up and next-step guidance.</li>
              </ul>
              <p className="zj-pricing-note">
                <strong>Field verification is not included in this package</strong>; it can be booked
                separately for PKR 10,000 if needed (or is included with the 100,000 Platinum
                package).
              </p>
              <p className="zj-pricing-note">
                (Note: One initial in-home assessment visit is included, and our team coordinates the
                meeting schedule remotely. The rest of the physical meetings will be managed by both
                families themselves, as physical presence of ZOUJJ consultant at meetings is
                exclusive to Platinum.)
              </p>
            </article>

            {/* 100,000 Platinum Package */}
            <article className="zj-pricing-card">
              <p className="zj-pricing-price">
                Rs. 100,000 <small>Total Package Price</small>
              </p>
              <div className="zj-pricing-terms">
                <div className="zj-pricing-term">
                  <p className="zj-pricing-termLabel">Advance Payment (Non-Refundable)</p>
                  <p className="zj-pricing-termValue">PKR 30,000</p>
                </div>
                <div className="zj-pricing-term">
                  <p className="zj-pricing-termLabel">Remaining</p>
                  <p className="zj-pricing-termNote">
                    Payable upon match confirmation (Rishta Tay Hone Par)
                  </p>
                  <p className="zj-pricing-termValue">PKR 70,000</p>
                </div>
              </div>
              <a
                href="/lounge/packages?plan=9"
                aria-label="Choose 100,000 Package, Rs. 100,000"
                className="zj-pricing-choose"
              >
                Choose
              </a>
              <hr />
              <h4>Services Included</h4>
              <ul>
                <li>Dedicated ZOUJJ consultant</li>
                <li>Individual attention</li>
                <li>Field verification included (Lahore Only)</li>
                <li>Direct communication with prospective families</li>
                <li>End-to-end VIP support until the match is finalized</li>
              </ul>
            </article>
          </div>
        </section>

        <p className="zj-pricing-advisory">
          Banks run maintenance between 12:00 AM and 7:00 AM PKT - please avoid transferring during
          those hours. Payment verification takes 24-48 hours.
        </p>
      </div>

      {/* Referral Rewards */}
      <section className="zj-pricing-rewards">
        <div className="zj-pricing-split">
          <header>
            <p className="zj-pricing-eyebrow">Referral Rewards</p>
            <h2>Invite More, Unlock More</h2>
          </header>
          <div className="zj-pricing-rewardGrid">
            <div>
              <h3>3 Referrals</h3>
              <p>Invite 3 new members and unlock 1 contact.</p>
            </div>
            <div>
              <h3>5 Referrals</h3>
              <p>Invite 5 new members and unlock 2 contacts.</p>
            </div>
            <div>
              <h3>10 Referrals</h3>
              <p>Invite 10 new members and unlock 5 contacts.</p>
            </div>
            <div>
              <h3>Get Your Code</h3>
              <p>Get your unique referral link or code and start inviting today.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Journey CTA */}
      <section className="zj-pricing-journey">
        <p>Start Your Journey</p>
        <h2>Ready to Find Your Life Partner?</h2>
        <a className="zj-pricing-action" href="https://zoujj.com/profile/">
          Fill Your Form
        </a>
      </section>

      {/* FAQs */}
      <section className="zj-pricing-split">
        <header>
          <p className="zj-pricing-eyebrow">FAQs</p>
          <h2>Frequently Asked Questions</h2>
        </header>
        <div>
          <details open>
            <summary>What is the advance payment?</summary>
            <p>
              The advance is the initial amount you pay to start your matchmaking search under the
              package you choose. The remaining amount is paid later, after your match is confirmed.
            </p>
          </details>
          <details>
            <summary>When do I pay the remaining amount?</summary>
            <p>
              The remaining amount is payable only when your match is confirmed (Rishta Tay Hone
              Par).
            </p>
          </details>
          <details>
            <summary>Which package should I choose?</summary>
            <p>
              The 25,000 Package (Lahore Only) is for those who want high-quality curated profile
              recommendations, basic screening and guidance, and one initial in-home assessment
              visit; after that, meeting scheduling, venues, and physical meetings are managed by
              both families. The 50,000 Package (Lahore Only) adds priority shortlisting and remote
              meeting coordination (field verification is not included in the 50,000 package and can
              be booked separately for PKR 10,000 if needed). The 100,000 Platinum Package (Lahore
              Only) provides a dedicated ZOUJJ consultant, field verification, and end-to-end VIP
              support until the match is finalized, including the consultant&apos;s physical
              presence at meetings.
            </p>
          </details>
          <details>
            <summary>How does the referral reward system work?</summary>
            <p>
              Each member gets a unique referral link or code. When new members join using it, your
              referral count increases and you unlock contacts at set milestones: 3 referrals unlock
              1 contact, 5 referrals unlock 2 contacts, and 10 referrals unlock 5 contacts.
            </p>
          </details>
          <details>
            <summary>Is my personal information safe?</summary>
            <p>
              Yes. We take privacy seriously and handle your details with care. You can read more in
              our <a href="/legal#privacy-policy">Privacy Policy</a>.
            </p>
          </details>
        </div>
      </section>
    </main>
    <PackagesFooter />
    </>
  );
}
