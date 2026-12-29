// Dropdown option lists - recovered from the original Zoujj WordPress/Elementor
// profile form (orig-form.json). Bilingual labels are kept exactly as the original
// showed them. Lists ending in "Other" open a free-text input via SelectOther.
export const OTHER = "Other";

// Original "Relationship" select - who the profile is being created for.
export const RELATIONSHIPS = [
  "Myself",
  "My Son",
  "My Daughter",
  "My Brother",
  "My Sister",
  "My Friend",
  "My Relative"
] as const;

// Extra option offered only in admin profile forms (not shown to members).
export const ADMIN_ONLY_RELATIONSHIPS = ["My Client"] as const;
export const ADMIN_RELATIONSHIPS = [...RELATIONSHIPS, ...ADMIN_ONLY_RELATIONSHIPS] as const;

// Original "Colour" select (recovered under the 'dob' key in the scrape).
export const COMPLEXIONS = [
  "Fair / گورا",
  "Wheatish / گندمی",
  "Dusky / سانولا",
  "Dark / گہرا"
] as const;

// Client-requested simplification (Dec 2026): only two marital categories.
// Old profiles with Never Married/Divorced/Widowed/Separated/Others are
// normalised for display and filters via displayMarital().
export const MARITAL = [
  "First Marriage",
  "Second Marriage",
] as const;

/** Map old marital labels to the two current categories (details go in comments). */
export function displayMarital(value: string | null | undefined): string {
  const v = (value ?? "").trim();
  if (!v) return "";
  if (v === "First Marriage" || v === "Second Marriage") return v;
  if (/never\s*married|single|unmarried|غیر شادی شدہ/i.test(v)) return "First Marriage";
  return "Second Marriage";
}

// Client-requested "when do you want to marry" timeline (Others → free text).
export const MARRIAGE_TIMELINES = [
  "Within 1 to 6 Months",
  "Within 6 Months to 1 Year",
  "Within 1 to 2 Years",
  "Others",
] as const;

// Original "Children Details" select.
export const CHILDREN_DETAILS = [
  "No Children (کوئی بچہ نہیں)",
  "Has Children - Living Together (بچے ہیں اور ساتھ رہتے ہیں)",
  "Has Children - Not Living Together (بچے ہیں لیکن ساتھ نہیں رہتے)"
] as const;

// Original "Brothers" / "Sisters" selects (0-6, recovered under the
// 'house_size' and 'sisters' keys in the scrape).
export const SIBLING_COUNTS = ["0", "1", "2", "3", "4", "5", "6"] as const;

// "Number of Children" options were not recovered (its scrape key holds the
// gender list instead) - numeric count consistent with the sibling selects.
export const CHILDREN_COUNTS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"] as const;

// Original "Country" select (recovered under the 'monthly_income' key).
export const COUNTRY_SCOPES = ["Pakistan", "Overseas / International"] as const;

// Monthly income brackets (original form's income options were not recovered;
// PKR bands chosen for the Pakistani market).
export const INCOMES = [
  "Under Rs. 50,000",
  "Rs. 50,000 - 100,000",
  "Rs. 100,000 - 200,000",
  "Rs. 200,000 - 500,000",
  "Rs. 500,000 - 1,000,000",
  "Over Rs. 1,000,000",
  "Prefer not to say",
  OTHER,
] as const;

// Original "House" select (recovered under the 'location' key in the scrape).
// House is compulsory only for accounts created on/after this (client: "new accounts from now on").
// Must match the cutoff in migration 027.
export const HOUSE_REQUIRED_SINCE = "2026-11-16T03:15:00Z";
export const houseRequiredFor = (createdAt?: string | null) =>
  !createdAt || new Date(createdAt).getTime() >= Date.parse(HOUSE_REQUIRED_SINCE);

// "Others" reveals a free-text box (e.g. Government Provided / Company Provided).
export const HOUSES = ["Own", "Rent", "Flat", "Others"] as const;

// House size options (original options not recovered; common Pakistani plot sizes).
export const HOUSE_SIZES = ["3 Marla", "5 Marla", "7 Marla", "10 Marla", "1 Kanal", "2 Kanal or more", OTHER] as const;

// Photo privacy choices (original options not recovered).
export const PHOTO_PRIVACY = [
  "Visible to all members",
  "Visible only after I accept a request",
  "Blurred until I accept a request",
] as const;

export const PROFESSIONS = [
  "Banker / Finance Professional",
  "Doctor / Healthcare Professional",
  "Engineer",
  "IT & Software Professional",
  "Educator / Teacher / Academician",
  "Legal Professional / Lawyer",
  "Business Executive / Manager",
  "Business Owner / Entrepreneur",
  "Call Center / BPO Professional",
  "Armed Forces / Law Enforcement",
  "Government Civil Services",
  "Media & Creative Professional",
  "Marketing / Sales",
  "Aviation Professional",
  "Real Estate & Construction",
  "Freelancer / Digital Specialist",
  "Student",
  "Homemaker",
  "Other"
] as const;

// Professions for which Zoujj never collects or displays photos (men and women).
// Keep in sync with public.is_photo_exempt_profession() in migration 040.
export const PHOTO_EXEMPT_PROFESSIONS = [
  "Armed Forces / Law Enforcement",
  "Aviation Professional",
] as const;

export type PhotoExemptProfession = (typeof PHOTO_EXEMPT_PROFESSIONS)[number];

export function isPhotoExemptProfession(profession: string | null | undefined): boolean {
  const value = (profession ?? "").trim();
  return (PHOTO_EXEMPT_PROFESSIONS as readonly string[]).includes(value);
}

/** Placeholder shown to other members instead of a photo for exempt professions. */
export const PHOTO_EXEMPT_EMPTY_LABEL =
  "Photos not shared for this profession / اس پیشے کے لیے تصاویر شیئر نہیں کی جاتیں";

export const EDUCATION = [
  "Primary School",
  "Matric or below",
  "High School / Intermediate",
  "Bachelors",
  "Masters",
  "M.Phil",
  "Doctorate / Ph.D.",
  "Medical Sciences",
  "D Pharmacy",
  "Law (LL.B/LL.M)",
  "Chartered Accountant (CA/ACCA)",
  "Islamic / Aalimah Studies",
  "Technical Diploma",
  "Other"
] as const;

// Caste / Biradari dropdown list (A-Z). Keep "Other (Specify)" last so
// members whose caste is not listed can type their own.
export const CASTES = [
  "Abbasi", "Afridi", "Alvi", "Ansari", "Arain", "Awan", "Bajwa", "Baloch", "Bangash",
  "Bhatti", "Bhutto", "Bohra", "Brahui", "Bugti", "Bukhari", "Butt", "Chaudhry", "Chauhan",
  "Cheema", "Dahar", "Dar", "Dhudhi", "Dogar", "Farooqi", "Gakhar", "Gardezi", "Gilani",
  "Gill", "Gondal", "Gorchani", "Gujjar", "Hashmi", "Jaffri", "Janjua", "Jat", "Jhok",
  "Jokhio", "Joya", "Jutt", "Kalhoro", "Kamboh", "Kashmiri", "Khagga", "Khanzada", "Kharal",
  "Khattak", "Khoja", "Khokhar", "Khoso", "Khan", "Langah", "Leghari", "Lone", "Mahar",
  "Malik", "Marri", "Mazari", "Memon", "Mengal", "Mir", "Mirza", "Mohmand", "Mughal",
  "Naqvi", "Niazi", "Noon", "Orakzai", "Qureshi", "Raisani", "Rajput", "Randhawa", "Ranjha",
  "Rathore", "Rizvi", "Sammo", "Sandhu", "Shah", "Sheikh", "Shinwari", "Sial", "Siddiqui",
  "Soomro", "Syed", "Talpur", "Tarar", "Tiwana", "Usmani", "Virk", "Warraich", "Yousafzai",
  "Zaidi", "Other (Specify)",
] as const;

export const SECTS = [
  "Sunni - Barelvi (سنی - بریلوی)",
  "Sunni - Deobandi (سنی - دیوبندی)",
  "Sunni - Ahl-e-Hadith (سنی - اہل الحدیث)",
  "Shia (اہل التشيع / شیعہ)",
  "Other"
] as const;

export const RELIGIONS = [
  "Islam",
  "Christianity",
  "Hinduism",
  "Sikhism",
  "Judaism",
  "Buddhism",
  "No religion"
] as const;

export const CITIES = [
  "Lahore", "Karachi", "Islamabad", "Rawalpindi", "Faisalabad", "Multan", "Peshawar",
  "Gujranwala", "Sialkot", "Quetta", "Hyderabad", "Overseas", OTHER,
] as const;

// Original "Province" select - exact original labels.
export const PROVINCES = [
  "Punjab", "Sindh", "Khyber Pakhtunkhwa", "Balochistan", "Gilgit Baltistan", "Azad Jammu and Kashmir", "Islamabad Capital Territory",
] as const;

// Complete original per-province city lists.
export const PROVINCE_CITIES: Record<string, string[]> = {
  "Punjab": ["Abdul Hakeem","Ahmadpur East","Ahmed Nager Chatha","Ali Pur","Arifwala","Attock","Bahawalnagar","Bahawalpur","Bhalwal","Bhakkar","Bhera","Burewala","Chakwal","Chawinda","Chichawatni","Chiniot","Chishtian","Chunian","Daska","Depalpur","Dera Ghazi Khan","Dina","Dinga","Dudhial","Faisalabad","Fateh Jang","Fort Abbas","Ghakhar Mandi","Gojra","Gujranwala","Gujrat","Hafizabad","Haroonabad","Hasan Abdal","Hasilpur","Haveli Lakha","Hujra Shah Muqeem","Isa Khel","Jalalpur Jattan","Jalalpur Pirwala","Jampur","Jaranwala","Jhang","Jhelum","Kabirwala","Kahror Pakka","Kallar Kahar","Kamalia","Kamoke","Kasur","Khanewal","Khanpur","Kharian","Khewra","Khushab","Kot Addu","Kot Radha Kishan","Lahore","Lalamusa","Layyah","Liaquatpur","Lodhran","Mailsi","Malakwal","Mandi Bahauddin","Mian Channu","Mianwali","Multan","Muridke","Murree","Muzaffargarh","Nankana Sahib","Narowal","Noorpur Thal","Okara","Pakpattan","Pasrur","Pattoki","Phalia","Pindi Bhattian","Pindi Gheb","Rabwah (Chenab Nagar)","Rahim Yar Khan","Raiwind","Rajanpur","Rawalpindi","Renala Khurd","Sadiqabad","Sahiwal","Sambrial","Samundri","Sangla Hill","Sargodha","Shahkot","Shakargarh","Sharqpur","Sheikhupura","Shorkot","Shujabad","Sialkot","Sohawa","Talagang","Tandlianwala","Taunsa Sharif","Taxila","Toba Tek Singh","Vehari","Wah Cantt","Wazirabad","Yazman","Zafarwal"],
  "Sindh": ["Badah","Badin","Bakrani","Bandhi","Berani","Bhan Syedabad","Bulri Shah Karim","Chachro","Chamber","Chhor","Choondiko","Dadu","Daharki","Daur","Digri","Diplo","Dokri","Faiz Ganj","Gambat","Garhi Khairo","Garhi Yasin","Ghotki","Ghauspur","Golarchi (Shaheed Fazal Rahu)","Hala","Hyderabad","Islamkot","Jacobabad","Jam Nawaz Ali","Jamshoro","Jhudo","Johi","Kandiaro","Kandhkot","Kambar (Qambar)","Karachi","Kashmore","Khairpur","Khairpur Nathan Shah","Khipro","Kot Diji","Kotri","Kunri","Lakhi Ghulam Shah","Larkana","Madeji","Matiari","Matli","Mehar","Mehrabpur","Miandoat","Mirpur Bathoro","Mirpur Khas","Mirpur Mathelo","Mirwah Gorchani","Mithi","Moro","Nagarparkar","Nasirabad","Naudero","Naukot","Naushahro Feroze","Nawabshah (Shaheed Benazirabad)","Pano Akil","Pir Jo Goth","Pithoro","Rajo Khanani","Ranipur","Rato Dero","Rohri","Sakrand","Samaro","Sanghar","Sanjhoro","Sehwan Sharif","Setharja","Shahdadkot","Shahdadpur","Shahpur Chakar","Shah Bandar","Shikarpur","Sinjhoro","Sobhodero","Sujawal","Sukkur","Tangwani","Tando Adam","Tando Allahyar","Tando Bago","Tando Ghulam Ali","Tando Jam","Tando Muhammad Khan","Thari Mirwah","Thatta","Thul","Ubauro","Umerkot","Warah"],
  "Khyber Pakhtunkhwa": ["Abbottabad","Akora Khattak","Alpuri","Amandi","Balakot","Bannu","Barikot","Batkhela","Battagram","Bisham","Chakdara","Charbagh","Charsadda","Cherat","Chitral","Dargai","Dasu","Dera Ismail Khan","Dir","Doaba","Drosh","Ghalanai","Hangu","Haripur","Havelian","Jehangira","Judba","Kalaya","Karak","Khwazakhela","Kohat","Kolai","Kulachi","Lakki Marwat","Landi Kotal","Mansehra","Mardan","Mingora","Miranshah","Naran","Nowshera","Oghi","Pabbi","Parachinar","Pattan","Peshawar (Provincial Capital)","Risalpur","Sadda","Saidu Sharif","Samarbagh","Swabi","Takht-i-Bahi","Tank","Thai","Timergara","Topi","Wana"],
  "Balochistan": ["Awaran","Barkhan","Bela","Bhag","Buleda","Chaman","Chagai","Chator","Dera Bugti","Dera Murad Jamali","Dhana Sar","Duki","Gandawa","Gwadar","Harnai","Hub","Jiwani","Jhal Magsi","Kalat","Kharan","Khuzdar","Kohlu","Loralai","Mastung","Mach","Mao Trangi","Nushki","Nasirabad (Balochistan)","Ormara","Panjgur","Pishin","Pasni","Quetta (Provincial Capital)","Qila Abdullah","Qila Saifullah","Robat","Sibi","Sohbatpur","Surab","Turbat (Kech)","Tump","Usta Muhammad","Uthal","Washuk","Wadh","Ziarat","Zhob"],
  "Gilgit Baltistan": ["Aliabad","Altit","Astor (Astore)","Babusar","Bagrot","Bunji","Chalt","Chilas","Chimikdas","Tangir","Danyore","Darel","Gahkuch","Eidgah","Gilgit (Capital)","Gulmit","Gupis","Haldi","Hassanabad","Hopper","Hushe","Ishkoman","Juglot","Karimabad","Khaplu","Kharmang","Sost","Minapin","Nagar Khas","Naltar","Passu","Phander","Shigar","Shimshal","Skardu","Sumayar","Tolti","Yasin"],
  "Azad Jammu and Kashmir": ["Abbaspur","Afzalpur","Athmuqam","Bagh","Baloch","Barnala","Bhimber","Birpani","Charhoi","Chhatar","Chikar","Dadyal","Dhirkot","Dulaih Jattan","Fatehpur Thakiala (Nakyal)","Garhi Dupatta","Hajira","Hari Ghel","Hattian Bala","Haveli (Kahuta)","Islamgarh","Kel","Khawra","Khuiratta","Khurshidabad","Kotli","Leepa","Mang","Mangla","Mirpur","Mumtazabad","Muzaffarabad (Capital)","Naseerabad (Patika)","Pallandri (Palandri)","Rawalakot","Rera","Samahni","Sehnsa","Sharda","Tarar Khel","Thorar"],
  "Islamabad Capital Territory": ["Islamabad"],
};

// Original "Overseas Countries" select - exact bilingual labels as shown
// in the original form (Urdu name glued to the Latin name).
export const COUNTRIES = [
  "افغانستانAfghanistan",
  "البانیہAlbania",
  "الجزائرAlgeria",
  "انڈوراAndorra",
  "انگولاAngola",
  "انٹیگوا و باربوڈاAntigua and Barbuda",
  "ارجنٹائنArgentina",
  "آرمینیاArmenia",
  "آسٹریلیاAustralia",
  "آسٹریاAustria",
  "آذربائیجانAzerbaijan",
  "بہاماسBahamas",
  "بحرینBahrain",
  "بنگلہ دیشBangladesh",
  "بارباڈوسBarbados",
  "بیلاروسBelarus",
  "بیلجیمBelgium",
  "بیلیزBelize",
  "بیننBenin",
  "بھوٹانBhutan",
  "بولیویاBolivia",
  "بوسنیا و ہرزیگوویناBosnia and Herzegovina",
  "بوٹسواناBotswana",
  "برازیلBrazil",
  "برونائیBrunei",
  "بلغاریہBulgaria",
  "برکینا فاسوBurkina Faso",
  "برونڈیBurundi",
  "کیبو ورڈےCabo Verde",
  "کمبوڈیاCambodia",
  "کیمرونCameroon",
  "کینیڈاCanada",
  "سینٹرل افریقن ریپبلکCentral African Republic",
  "چاڈChad",
  "چلیChile",
  "چینChina",
  "کولمبیاColombia",
  "کوموروسComoros",
  "کانگو (برازاویل)Congo (Congo-Brazzaville)",
  "کانگو (کنشاسا)Democratic Republic of the Congo",
  "کوسٹاریکاCosta Rica",
  "کروشیاCroatia",
  "کیوباCuba",
  "سائپرس (قبرص)Cyprus",
  "چیک جمہوریہCzech Republic (Czechia)",
  "ڈنمارکDenmark",
  "جبوتیDjibouti",
  "ڈومینیکاDominica",
  "ڈومینیکن ریپبلکDominican Republic",
  "ایکواڈورEcuador",
  "مصرEgypt",
  "ایل سیلواڈورEl Salvador",
  "ایکواٹوریل گنیEquatorial Guinea",
  "اریٹیریاEritrea",
  "ایسٹونیاEstonia",
  "ایسواتینی (سوازی لینڈ)Eswatini",
  "ایتھوپیاEthiopia",
  "فیجیFiji",
  "فن لینڈFinland",
  "فرانسFrance",
  "گیبونGabon",
  "گمبیاGambia",
  "جارجیاGeorgia",
  "جرمنیGermany",
  "گھاناGhana",
  "یونانGreece",
  "گریناڈاGrenada",
  "گوئٹے مالاGuatemala",
  "گنیGuinea",
  "گنی بساؤGuinea-Bissau",
  "گیاناGuyana",
  "ہیٹیHaiti",
  "ہونڈوراسHonduras",
  "ہنگریHungary",
  "آئس لینڈIceland",
  "بھارتIndia",
  "انڈونیشیاIndonesia",
  "ایرانIran",
  "عراقIraq",
  "آئرلینڈIreland",
  "اسرائیلIsrael",
  "اٹلیItaly",
  "آئیوری کوسٹIvory Coast (Côte d'Ivoire)",
  "جمیکاJamaica",
  "جاپانJapan",
  "اردنJordan",
  "قازقستانKazakhstan",
  "کینیاKenya",
  "کیریباتیKiribati",
  "کویتKuwait",
  "کرغزستانKyrgyzstan",
  "لاؤسLaos",
  "لٹویاLatvia",
  "لبنانیLebanon",
  "لیسوتھوLesotho",
  "لائبیریاLiberia",
  "لیبیاLibya",
  "لیختنشٹائنLiechtenstein",
  "لیتھوانیاLithuania",
  "لکسمبرگLuxembourg",
  "مڈغاسکرMadagascar",
  "ملاویMalawi",
  "ملائیشیاMalaysia",
  "مالدیپMaldives",
  "مالیMali",
  "مالٹاMalta",
  "مارشل آئی لینڈزMarshall Islands",
  "موریطانیہMauritania",
  "ماریشسMauritius",
  "میکسیکوMexico",
  "میکرونیشیاMicronesia",
  "مولڈوواMoldova",
  "موناکوMonaco",
  "منگولیاMongolia",
  "مونٹی نیگروMontenegro",
  "مراکشMorocco",
  "موزمبیقMozambique",
  "میانمار (برما)Myanmar (Burma)",
  "نمیبیاNamibia",
  "ناوروNauru",
  "نیپالNepal",
  "نیدرلینڈز (ہالینڈ)Netherlands",
  "نیوزی لینڈNew Zealand",
  "نکاراگواNicaragua",
  "نائجرNiger",
  "نائجیریاNigeria",
  "شمالی کوریاNorth Korea",
  "مقدونیہNorth Macedonia",
  "ناروےNorway",
  "عمانOman",
  "پالاؤPalau",
  "فلسطینPalestine",
  "پاناماPanama",
  "پاپوا نیو گنیPapua New Guinea",
  "پیراگوئےParaguay",
  "پیروPeru",
  "فلپائنPhilippines",
  "پولینڈPoland",
  "پرتگالPortugal",
  "قطرQatar",
  "رومانیہRomania",
  "روسRussia",
  "روانڈاRwanda",
  "سینٹ کٹس اینڈ نیوسSaint Kitts and Nevis",
  "سینٹ لوشیاSaint Lucia",
  "سینٹ ونسنٹ اینڈ گرینیڈائنزSaint Vincent and the Grenadines",
  "ساموواSamoa",
  "سان مارینوSan Marino",
  "ساؤ ٹومے و پرنسپےSao Tome and Principe",
  "سعودی عربSaudi Arabia",
  "سینیگالSenegal",
  "سربیاSerbia",
  "سیشلزSeychelles",
  "سیرالیونSierra Leone",
  "سنگاپورSingapore",
  "سلوواکیہSlovakia",
  "سلووینیاSlovenia",
  "سلیمان آئی لینڈزSolomon Islands",
  "صومالیہSomalia",
  "جنوبی افریقہSouth Africa",
  "جنوبی کوریاSouth Korea",
  "جنوبی سوڈانSouth Sudan",
  "اسپینSpain",
  "سری لنکاSri Lanka",
  "سوڈانSudan",
  "سورینامSuriname",
  "سویڈنSweden",
  "سوئٹزرلینڈSwitzerland",
  "سوریا (شام)Syria",
  "تائیوانTaiwan",
  "تاجکستانTajikistan",
  "تنزانیہTanzania",
  "تھائی لینڈThailand",
  "تیمور لیسٹےTimor-Leste",
  "ٹوگوTogo",
  "ٹونگاTonga",
  "ٹرینیڈاڈ و ٹوباگوTrinidad and Tobago",
  "تیونسTunisia",
  "ترکیہTurkey",
  "ترکمانستانTurkmenistan",
  "تووالوTuvalu",
  "یوگنڈاUganda",
  "یوکرینUkraine",
  "متحدہ عرب امارات (UAE)United Arab Emirates",
  "برطانیہ (UK)United Kingdom",
  "امریکہ (USA)United States of America",
  "یوراگوئےUruguay",
  "ازبکستانUzbekistan",
  "وانواتوVanuatu",
  "ویٹیکن سٹیVatican City",
  "وینزویلاVenezuela",
  "ویتنامVietnam",
  "یمنYemen",
  "زیمبیاZambia",
  "زمبابوےZimbabwe"
] as const;

// Height options in ft/in, value stored as cm
export const HEIGHTS: { label: string; cm: number }[] = (() => {
  const out: { label: string; cm: number }[] = [];
  for (let ft = 4; ft <= 7; ft++) {
    for (let inch = 0; inch < 12; inch++) {
      if (ft === 7 && inch > 0) break;
      out.push({ label: `${ft}'${inch}"`, cm: Math.round((ft * 12 + inch) * 2.54) });
    }
  }
  return out;
})();

// Feet/inches label for a stored centimetre height, e.g. `5'7"`.
export function feetInches(cm: string | number | null | undefined): string {
  const n = Number(cm);
  if (!Number.isFinite(n) || n <= 0) return "";
  const exact = HEIGHTS.find((h) => h.cm === Math.round(n));
  if (exact) return exact.label;
  const totalInches = Math.round(n / 2.54);
  return `${Math.floor(totalInches / 12)}'${totalInches % 12}"`;
}

// Admin display: feet/inches alongside centimetres, e.g. `5'7" (170 cm)`.
export function formatHeightCm(cm: string | number | null | undefined): string {
  const n = Number(cm);
  if (!Number.isFinite(n) || n <= 0) return "";
  return `${feetInches(n)} (${Math.round(n)} cm)`;
}

// Latest allowed DOB (members must be 18+), as YYYY-MM-DD.
export function adultCutoff(now = new Date()): string {
  const d = new Date(now); d.setFullYear(d.getFullYear() - 18);
  return d.toISOString().slice(0, 10);
}

export function ageFrom(dob: string | null | undefined, now = new Date()): number | null {
  if (!dob) return null;
  const b = new Date(dob);
  let a = now.getFullYear() - b.getFullYear();
  const m = now.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) a--;
  return a;
}

// Map old "Dusk" stored values to display "Dusky"
export function displayComplexion(stored: string | null | undefined): string {
  if (stored === "Dusk / سانولا") return "Dusky / سانولا";
  return stored || "";
}
