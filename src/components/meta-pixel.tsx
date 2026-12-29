"use client";

import { useEffect, useRef } from "react";
import Script from "next/script";
import { usePathname } from "next/navigation";
import { META_PIXEL_ID, trackMetaEvent } from "@/lib/meta-pixel";

// Loads the Meta Pixel once in the root layout and reports a PageView for
// each client-side route change. Renders nothing when the pixel ID is unset.
export default function MetaPixel() {
  const pathname = usePathname();
  // The bootstrap snippet below already tracks the first PageView; only later
  // pathname changes need an extra event. Initializing to the current path
  // also keeps React strict-mode's double effect from firing a duplicate.
  const lastPathname = useRef(pathname);

  useEffect(() => {
    if (!META_PIXEL_ID || lastPathname.current === pathname) return;
    lastPathname.current = pathname;
    trackMetaEvent("PageView");
  }, [pathname]);

  if (!META_PIXEL_ID) return null;

  return (
    <Script id="meta-pixel" strategy="afterInteractive">
      {`!function(f,b,e,v,n,t,s)
{if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};
if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];
s.parentNode.insertBefore(t,s)}(window, document,'script',
'https://connect.facebook.net/en_US/fbevents.js');
fbq('init', '${META_PIXEL_ID}');
fbq('track', 'PageView');`}
    </Script>
  );
}
