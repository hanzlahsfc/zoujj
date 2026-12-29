import Image from "next/image";

export default function PackagesFooter() {
  return (
    <footer className="w-full border-t border-[#e9e2e0] bg-[#f3efee] px-5 pb-20 pt-10 text-[#1f1a1b] sm:px-[4%] sm:pb-16 sm:pt-12">
      <div className="mx-auto w-full">
        <div className="grid gap-8 border-b border-[#dfd7d5] pb-9 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <Image
              src="/zoujj-logo.png"
              alt="Zoujj"
              width={140}
              height={56}
              className="mb-3.5 h-14 w-auto"
            />
            <p className="text-sm leading-relaxed text-[#5c5355]">
              Zoujj™ is Pakistan&apos;s privacy first matrimonial platform dedicated strictly to
              serious marriage proposals and verified family matchmaking.
            </p>
          </div>

          <nav aria-labelledby="footer-explore">
            <h2
              id="footer-explore"
              className="mb-3.5 text-sm font-bold uppercase tracking-wide text-[#440D10]"
            >
              Explore
            </h2>
            <ul className="space-y-2.5 text-sm text-[#5c5355] [&_a:hover]:text-[#440D10]">
              <li>
                <a href="https://zoujj.com/">Home</a>
              </li>
              <li>
                <a href="https://zoujj.com/about/">About Zoujj</a>
              </li>
              <li>
                <a href="/packages" aria-current="page">
                  Packages &amp; Pricing
                </a>
              </li>
            </ul>
          </nav>

          <nav aria-labelledby="footer-services">
            <h2
              id="footer-services"
              className="mb-3.5 text-sm font-bold uppercase tracking-wide text-[#440D10]"
            >
              Services
            </h2>
            <ul className="space-y-2.5 text-sm text-[#5c5355] [&_a:hover]:text-[#440D10]">
              <li>
                <a href="https://zoujj.com/home-visit/">Book Home Visit</a>
              </li>
              <li>
                <a href="https://zoujj.com/field-verification/">Book Field Verification</a>
              </li>
              <li>
                <a href="https://zoujj.com/book-legal-consultation/">Book Legal Consultation</a>
              </li>
            </ul>
          </nav>

          <nav aria-labelledby="footer-legal">
            <h2
              id="footer-legal"
              className="mb-3.5 text-sm font-bold uppercase tracking-wide text-[#440D10]"
            >
              Legal &amp; Contact
            </h2>
            <ul className="space-y-2.5 text-sm text-[#5c5355] [&_a:hover]:text-[#440D10]">
              <li>
                <a href="/legal#privacy-policy">Privacy Policy</a>
              </li>
              <li>
                <a href="/legal#terms-and-conditions">Terms &amp; Conditions</a>
              </li>
              <li>
                <a href="/legal#refund-policy">Refund &amp; Payment Policy</a>
              </li>
              <li>
                <a href="/legal#contact-us">Contact Us</a>
              </li>
            </ul>
          </nav>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-6 border-b border-[#dfd7d5] py-6">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-[#1f1a1b]">
            <span>Follow us on:</span>
            <a
              href="https://zoujj.com/contact/"
              aria-label="Facebook"
              title="Facebook"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#cfc5c3] bg-white text-[#440D10] transition-colors hover:border-[#440D10] hover:bg-[#440D10] hover:text-white"
            >
              <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4" aria-hidden="true">
                <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5Z" />
              </svg>
            </a>
            <a
              href="https://zoujj.com/contact/"
              aria-label="Instagram"
              title="Instagram"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#cfc5c3] bg-white text-[#440D10] transition-colors hover:border-[#440D10] hover:bg-[#440D10] hover:text-white"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-4 w-4"
                aria-hidden="true"
              >
                <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37Z" />
                <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
              </svg>
            </a>
            <a
              href="https://wa.me/923334685684"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="WhatsApp"
              title="WhatsApp"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#cfc5c3] bg-white text-[#440D10] transition-colors hover:border-[#440D10] hover:bg-[#440D10] hover:text-white"
            >
              <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4" aria-hidden="true">
                <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2Zm5.82 14.01c-.25.7-1.43 1.34-1.99 1.42-.51.08-1.15.11-1.85-.11-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.27-5.06-4.47-.15-.2-1.21-1.61-1.21-3.07 0-1.46.76-2.18 1.03-2.48.27-.3.59-.38.79-.38h.57c.18 0 .43-.07.67.51.25.6.85 2.07.92 2.22.07.15.12.33.02.53-.1.2-.15.33-.3.5-.15.18-.32.4-.45.54-.15.15-.31.31-.13.61.18.3.78 1.29 1.68 2.09 1.15 1.03 2.12 1.35 2.42 1.5.3.15.48.13.66-.08.18-.2.76-.88.96-1.18.2-.3.4-.25.67-.15.27.1 1.73.82 2.03.97.3.15.5.22.57.34.08.13.08.73-.17 1.43Z" />
              </svg>
            </a>
          </div>
        </div>

        <div className="flex flex-col items-start gap-2.5 pt-5 text-[13px] text-[#5c5355]">
          <span>© 2026 Zoujj. All Rights Reserved</span>
          <span className="font-semibold text-[#440D10]">Strictly for Serious Marriage Proposals</span>
        </div>
      </div>
    </footer>
  );
}
