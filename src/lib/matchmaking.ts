export type GenderType = "male" | "female";
export type DecisionChoice = "exchange_whatsapp" | "packages" | "close";

export const STAGE_HEADING_UR: Record<GenderType, string> = {
  male: "مرحلہ 1: لڑکی کی طرف سے لڑکے کے لیے 3 سوالات (MCQs)",
  female: "مرحلہ 2: لڑکے کی طرف سے لڑکی کے لیے 3 سوالات (MCQs)",
};

export const OPTION_LETTERS = ["A", "B", "C", "D"] as const;

export const OFFICIAL_WHATSAPP_NUMBER = "923334685684";

export const CONSULTANCY_WHATSAPP_MESSAGE_UR =
  "السلام علیکم ZOUJJ ٹیم! میں نے ویب سائٹ پر پروفائل ان لاک کیا ہے اور سوالات کی ہم آہنگی مکمل ہو گئی ہے۔ میں اس رشتے کے حوالے سے ZOUJJ کی کنسلٹنسی سروس لینا چاہتا/چاہتی ہوں۔";

export const CONSULTANCY_WHATSAPP_HREF = `https://wa.me/${OFFICIAL_WHATSAPP_NUMBER}?text=${encodeURIComponent(
  CONSULTANCY_WHATSAPP_MESSAGE_UR
)}`;

export const CONSULTANCY_SERVICES = [
  {
    titleUr: "سنگل پروفائل کال میڈیشن (1,000 PKR)",
    titleEn: "Single Profile Call Mediation — PKR 1,000",
    descUr:
      "اس ایک پروفائل کے لیے ہماری ٹیم فون پر بات چیت اور ابتدائی ہم آہنگی کروائے گی (فزیکل وزٹ شامل نہیں)۔",
    descEn:
      "Our team coordinates phone outreach and initial alignment with both families for this single profile (no physical visit).",
  },
  {
    titleUr: "فیلڈ ویریفیکیشن (10,000 PKR — صرف لاہور / Lahore Only)",
    titleEn: "Field Verification — PKR 10,000 (Lahore Only)",
    descUr:
      "اگر بات آگے بڑھ جائے تو ہماری ٹیم کے ذریعے گھر اور خاندان کی تصدیق کی جائے گی۔",
    descEn:
      "If things move forward, our team conducts in-person home and family verification in Lahore.",
  },
  {
    titleUr: "مکمل کنسلٹنسی پیکجز (25,000 / 50,000 / 100,000 PKR)",
    titleEn: "Full Consultancy Packages — PKR 25,000 / 50,000 / 100,000",
    descUr:
      "اگر آپ چاہتے ہیں کہ موزوں پروفائلز تلاش کرنے، بات چیت کرنے اور ملاقاتیں طے کروانے کا مکمل عمل ہماری ٹیم سنبھالے۔",
    descEn:
      "Full end-to-end profile search, family coordination, and meeting arrangements handled by our team.",
  },
] as const;

export const FINAL_OPTIONS = {
  exchange_whatsapp: {
    titleUr: "واٹس ایپ نمبر شیئر کریں",
    titleEn: "Share WhatsApp Number",
    textUr:
      "دونوں فریقین کی سوچ اور مزاج آپس میں ملتے ہیں، اس لیے باہمی رضامندی سے واٹس ایپ نمبر کا تبادلہ کیا جائے۔",
  },
  packages: {
    titleUr: "ZOUJJ کی کنسلٹنسی لیں",
    titleEn: "Take ZOUJJ Consultancy",
    textUr:
      "ہم اس رشتے کے حوالے سے ZOUJJ ٹیم کی میڈیشن، فیلڈ ویریفیکیشن، یا مکمل کنسلٹنسی سروس لینا چاہتے ہیں۔",
  },
  close: {
    titleUr: "رابطہ ختم / کلوز (Close Interaction)",
    titleEn: "Close Interaction",
    textUr:
      "فریق اول یا فریق دوم کی آپس میں انڈرسٹینڈنگ نہیں ہو سکی، اس لیے یہ سلسلہ یہیں پر باوقار طریقے سے کلوز کیا جاتا ہے۔",
  },
} as const;

export const MANAGED_PACKAGES_UR: Record<number, { badge: string; titleUr: string }> = {
  25000: {
    badge: "25,000 Package — Lahore Only",
    titleUr: "25,000 پیکج — صرف لاہور (ابتدائی ہوم وزٹ، معیاری پروفائل سفارشات اور بنیادی مشاورت)",
  },
  50000: {
    badge: "50,000 Package — Lahore Only",
    titleUr: "50,000 پیکج — صرف لاہور (ترجیحی تلاش، فون کوآرڈینیشن اور میٹنگ شیڈولنگ — فیلڈ ویریفیکیشن شامل نہیں)",
  },
  100000: {
    badge: "100,000 Package — Platinum (Lahore Only)",
    titleUr: "100,000 پیکج — پلاٹینم (صرف لاہور): مخصوص ZOUJJ کنسلٹنٹ، فیلڈ ویریفیکیشن اور مکمل وی آئی پی سپورٹ",
  },
};

export const UPGRADE_NOTICE = {
  titleUr: "پیکج اپ گریڈ درکار ہے",
  bodyUr:
    "یہ ممبر بڑے پیکج پر ہیں۔ رابطے کی درخواست بھیجنے کے لیے براہِ کرم پہلے اپنا پیکج اپ گریڈ کریں۔",
  bodyEn:
    "This member is on a higher matchmaking package. Please upgrade your package first to send a contact request.",
  ctaUr: "پیکجز دیکھیں اور اپ گریڈ کریں",
  ctaEn: "Upgrade Package",
} as const;

export const SAME_TIER_NOTICE = {
  bodyUr: "رابطے کی درخواست صرف ایک ہی پیکج ٹیئر کے ممبران کے درمیان بھیجی جا سکتی ہے۔",
  bodyEn: "Contact requests can only be sent between members on the same package tier.",
} as const;

export const BIG_PACKAGE_MANAGED_NOTICE = {
  titleUr: "ZOUJJ ٹیم کی زیرِ نگرانی پروفائل",
  bodyUr:
    "آپ کے پیکج کے تحت رابطے کی درخواستیں ZOUJJ کی میچ میکنگ ٹیم آپ کی جانب سے منظم اور ارسال کرتی ہے۔",
  bodyEn:
    "Under your managed matchmaking package, our ZOUJJ team coordinates and sends requests on your behalf.",
} as const;

// Mirrors public.masked_name(full_name) in SQL: first letter of every name part.
//   "Ahmed Raza Khan" / "ahmed raza khan" -> "M.A.K"
//   "Kiran Fatima"   -> "K.F"
//   "ayesha"         -> "A"
export function maskMemberName(fullName: string | null | undefined): string {
  const clean = (fullName ?? "").trim();
  if (!clean) return "Member";
  const parts = clean.split(/\s+/).filter(Boolean);
  return parts.map((w) => w[0].toUpperCase()).join(".");
}

export function whatsappHref(mobile: string | null | undefined): string | undefined {
  if (!mobile) return undefined;
  const digits = mobile.replace(/[^\d+]/g, "");
  if (/^03\d{9}$/.test(digits)) {
    return `https://wa.me/92${digits.slice(1)}`;
  }
  const clean = digits.replace(/^\+/, "");
  return clean.length >= 10 ? `https://wa.me/${clean}` : undefined;
}
