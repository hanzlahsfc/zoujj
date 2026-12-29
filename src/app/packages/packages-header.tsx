"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";

const NAV_LINKS = [
  { href: "https://zoujj.com/", label: "Home" },
  { href: "https://zoujj.com/home-visit/", label: "Book Home Visit" },
  { href: "https://zoujj.com/field-verification/", label: "Book Field Verification" },
  { href: "https://zoujj.com/about/", label: "About" },
  { href: "/packages", label: "Packages", current: true },
  { href: "https://zoujj.com/contact/", label: "Contact" },
] as const;

export default function PackagesHeader() {
  const [mobOpen, setMobOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const mobOpenRef = useRef(mobOpen);

  useEffect(() => {
    mobOpenRef.current = mobOpen;
  }, [mobOpen]);

  useEffect(() => {
    let lastY = window.scrollY || window.pageYOffset || 0;
    let ticking = false;

    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        const y = window.scrollY || window.pageYOffset || 0;
        if (y <= 100) {
          setHidden(false);
        } else if (y > lastY + 8 && !mobOpenRef.current) {
          setHidden(true);
        } else if (y < lastY - 8) {
          setHidden(false);
        }
        lastY = y;
        ticking = false;
      });
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={`sticky top-0 z-50 w-full bg-white shadow-[0_2px_18px_rgba(68,13,16,0.08)] transition-transform duration-200 will-change-transform ${
        hidden ? "-translate-y-[115%]" : "translate-y-0"
      }`}
    >
      {/* Top utility bar */}
      <div className="hidden border-b border-[#e9e2e0] bg-[#fcfafa] text-[13px] text-[#5c5355] md:block">
        <div className="mx-auto flex w-full items-center justify-between gap-4 px-[4%] py-2.5 flex-wrap">
          <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#440D10]">
            <span className="inline-block h-[7px] w-[7px] rounded-full bg-[#C89546]" />
            Strictly for Serious Marriage Proposals. Not a Dating App.
          </span>
          <div className="flex flex-wrap items-center gap-3.5">
            <a href="https://zoujj.com/about/" className="hover:text-[#440D10] transition-colors">
              About Us
            </a>
            <span className="text-[#d1c6c4]">|</span>
            <a href="https://zoujj.com/home-visit/" className="hover:text-[#440D10] transition-colors">
              Book Home Visit
            </a>
            <span className="text-[#d1c6c4]">|</span>
            <a
              href="https://zoujj.com/field-verification/"
              className="hover:text-[#440D10] transition-colors"
            >
              Book Field Verification
            </a>
            <span className="text-[#d1c6c4]">|</span>
            <a href="https://zoujj.com/contact/" className="hover:text-[#440D10] transition-colors">
              Contact Us
            </a>
          </div>
        </div>
      </div>

      {/* Main navigation bar */}
      <div className="mx-auto flex w-full items-center justify-between gap-4 px-4 py-2 md:px-[4%] md:py-4">
        <a href="https://zoujj.com/" aria-label="Zoujj home" className="shrink-0 flex items-center">
          <Image
            src="/zoujj-logo.png"
            alt="Zoujj"
            width={180}
            height={72}
            className="h-10 w-auto md:h-[68px]"
            priority
          />
        </a>

        <nav aria-label="Main navigation" className="hidden items-center gap-7 lg:flex">
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              aria-current={"current" in item && item.current ? "page" : undefined}
              className={`text-[15px] font-semibold transition-colors ${
                "current" in item && item.current
                  ? "text-[#440D10] underline underline-offset-4"
                  : "text-[#2d2426] hover:text-[#440D10]"
              }`}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-2.5 lg:flex">
          <a
            href="/login"
            className="inline-flex items-center justify-center rounded-full bg-gradient-to-br from-[#8c2440] to-[#440D10] px-5 py-2.5 text-sm font-semibold text-white shadow-[0_4px_14px_rgba(68,13,16,0.24)] hover:opacity-95 transition-opacity"
          >
            Sign Up / Login
          </a>
        </div>

        {/* Mobile quick CTA + hamburger */}
        <div className="flex items-center gap-2 lg:hidden">
          <a
            href="/login"
            className="whitespace-nowrap rounded-full bg-gradient-to-br from-[#8c2440] to-[#440D10] px-3.5 py-2 text-[12.5px] font-bold text-white"
          >
            Sign Up / Login
          </a>
          <button
            type="button"
            aria-label="Open menu"
            aria-expanded={mobOpen}
            onClick={() => setMobOpen((v) => !v)}
            className="rounded-[10px] border-[1.5px] border-[#440D10] px-3 py-1.5 text-lg leading-none text-[#440D10]"
          >
            &#9776;
          </button>
        </div>
      </div>

      {/* Mobile menu drawer */}
      {mobOpen && (
        <nav
          aria-label="Mobile navigation"
          className="flex flex-col gap-1 border-t border-[#e9e2e0] bg-white px-6 pb-5 pt-3 lg:hidden"
        >
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              aria-current={"current" in item && item.current ? "page" : undefined}
              className="border-b border-[#f4efee] py-2.5 text-[15px] font-semibold text-[#440D10]"
            >
              {item.label}
            </a>
          ))}
          <div className="mt-3 flex gap-2.5">
            <a
              href="/signup"
              className="flex-1 rounded-full bg-gradient-to-br from-[#8c2440] to-[#440D10] py-2.5 text-center text-sm font-semibold text-white"
            >
              Sign Up
            </a>
            <a
              href="/login"
              className="flex-1 rounded-full border-[1.5px] border-[#440D10] bg-white py-2.5 text-center text-sm font-semibold text-[#440D10]"
            >
              Login
            </a>
          </div>
        </nav>
      )}
    </header>
  );
}
