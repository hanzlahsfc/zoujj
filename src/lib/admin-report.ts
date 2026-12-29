import type { SupabaseClient } from "@supabase/supabase-js";
import { ageFrom, displayMarital, formatHeightCm } from "@/lib/options";
import { splitProfileComments } from "@/lib/profile-text";
import { PACKAGE_TIER_SHORT, type PackageTier } from "@/lib/payments";

export type ReportProfile = {
  id: string;
  profile_code: string | null;
  full_name: string | null;
  gender: "male" | "female" | null;
  date_of_birth: string | null;
  city: string | null;
  area: string | null;
  current_city_abroad: string | null;
  home_city: string | null;
  marital_status: string | null;
  religion: string | null;
  sect: string | null;
  caste: string | null;
  education: string | null;
  profession: string | null;
  monthly_income: string | null;
  package_tier: PackageTier | null;
  is_admin_managed: boolean | null;
  status: string | null;
  role: string | null;
  is_complete: boolean | null;
  is_visible: boolean | null;
  mobile: string | null;
  email: string | null;
  created_at: string | null;
  event_id: string | null;
  relationship: string | null;
  marriage_timeline: string | null;
  children_details: string | null;
  children_count: number | null;
  height_cm: number | null;
  complexion: string | null;
  country: string | null;
  province: string | null;
  house: string | null;
  house_size: string | null;
  house_years: number | null;
  city_years: number | null;
  brothers: number | null;
  sisters: number | null;
  brothers_married: number | null;
  sisters_married: number | null;
  father_occupation: string | null;
  mother_occupation: string | null;
  father_birth_city: string | null;
  mother_birth_city: string | null;
  disability: string | null;
  disability_details: string | null;
  comments: string | null;
  bio: string | null;
};

export type ReportRequest = {
  id: string;
  sender_id: string;
  sender_name: string | null;
  sender_tier: PackageTier | null;
  sender_managed: boolean | null;
  recipient_id: string;
  recipient_name: string | null;
  recipient_tier: PackageTier | null;
  recipient_managed: boolean | null;
  status: "pending" | "pending_admin" | "accepted" | "rejected" | "admin_rejected" | "closed";
  charged_from: string | null;
  created_at: string;
  responded_at: string | null;
};

export type PossibleMatch = {
  male: ReportProfile;
  female: ReportProfile;
};

export type ProfileRequestStats = {
  sent: number;
  received: number;
  pending: number;
  accepted: number;
  sentList: string;
  receivedList: string;
};

export type AdminReport = {
  generatedAt: string;
  profiles: ReportProfile[];
  requests: ReportRequest[];
  matches: PossibleMatch[];
  summary: {
    total: number;
    male: number;
    female: number;
    firstMarriage: number;
    secondMarriage: number;
    complete: number;
    active: number;
    visible: number;
    managed: number;
    byTier: Record<string, number>;
    requestsTotal: number;
    requestsPending: number;
    requestsPendingAdmin: number;
    requestsAccepted: number;
    requestsRejected: number;
    requestsClosed: number;
    possibleMatches: number;
  };
  statsByProfile: Map<string, ProfileRequestStats>;
};

const REQUEST_STATUSES = ["pending_admin", "pending", "accepted", "rejected", "admin_rejected", "closed"] as const;

export async function loadAdminReport(supabase: SupabaseClient): Promise<AdminReport> {
  const [{ data: profileRows, error: profileErr }, ...requestResults] = await Promise.all([
    supabase
      .from("profiles")
      .select(
        "id, profile_code, full_name, gender, date_of_birth, city, area, current_city_abroad, home_city, marital_status, religion, sect, caste, education, profession, monthly_income, package_tier, is_admin_managed, status, role, is_complete, is_visible, mobile, email, created_at, event_id, relationship, marriage_timeline, children_details, children_count, height_cm, complexion, country, province, house, house_size, house_years, city_years, brothers, sisters, brothers_married, sisters_married, father_occupation, mother_occupation, father_birth_city, mother_birth_city, disability, disability_details, comments, bio",
      )
      .eq("role", "member")
      .order("created_at", { ascending: false })
      .limit(5000),
    ...REQUEST_STATUSES.map((status) =>
      supabase.rpc("admin_list_requests", { p_user: null, p_status: status }),
    ),
  ]);
  if (profileErr) throw new Error(`Failed to load profiles: ${profileErr.message}`);

  const requestMap = new Map<string, ReportRequest>();
  for (const res of requestResults) {
    if (res.error) throw new Error(`Failed to load requests: ${res.error.message}`);
    for (const row of (res.data ?? []) as ReportRequest[]) {
      if (row?.id) requestMap.set(row.id, row);
    }
  }
  const requests = [...requestMap.values()].sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));
  const profiles = (profileRows ?? []) as ReportProfile[];

  const statsByProfile = new Map<string, ProfileRequestStats>();
  const pairHasRequest = new Set<string>();
  const stat = (id: string) => {
    let s = statsByProfile.get(id);
    if (!s) {
      s = { sent: 0, received: 0, pending: 0, accepted: 0, sentList: "", receivedList: "" };
      statsByProfile.set(id, s);
    }
    return s;
  };
  for (const r of requests) {
    const isPending = r.status === "pending" || r.status === "pending_admin";
    const isAccepted = r.status === "accepted";
    const sender = stat(r.sender_id);
    sender.sent += 1;
    if (isPending || isAccepted) sender.sentList += `${sender.sentList ? "; " : ""}${r.recipient_name || "Member"} (${r.status})`;
    const recipient = stat(r.recipient_id);
    recipient.received += 1;
    if (isPending || isAccepted) recipient.receivedList += `${recipient.receivedList ? "; " : ""}${r.sender_name || "Member"} (${r.status})`;
    if (isPending) {
      sender.pending += 1;
      recipient.pending += 1;
    }
    if (isAccepted) {
      sender.accepted += 1;
      recipient.accepted += 1;
    }
    pairHasRequest.add([r.sender_id, r.recipient_id].sort().join("|"));
  }

  // Possible matches mirror the app's core contact rules: opposite gender,
  // complete + active + visible in the same group (event_id) and on the same
  // package tier, with no contact request existing between them yet.
  const active = profiles.filter(
    (p) =>
      p.status === "active" &&
      p.is_complete === true &&
      (p.gender === "male" || p.gender === "female") &&
      (p.is_visible !== false || p.is_admin_managed === true),
  );
  const males = active.filter((p) => p.gender === "male");
  const females = active.filter((p) => p.gender === "female");
  const matches: PossibleMatch[] = [];
  const MAX_MATCHES = 5000;
  for (const male of males) {
    for (const female of females) {
      if (matches.length >= MAX_MATCHES) break;
      if ((male.event_id ?? null) !== (female.event_id ?? null)) continue;
      if ((male.package_tier ?? "free") !== (female.package_tier ?? "free")) continue;
      const key = [male.id, female.id].sort().join("|");
      if (pairHasRequest.has(key)) continue;
      matches.push({ male, female });
    }
  }

  const byTier: Record<string, number> = {};
  for (const p of profiles) {
    const t = p.package_tier ?? "free";
    byTier[t] = (byTier[t] ?? 0) + 1;
  }
  const countStatus = (status: ReportRequest["status"]) => requests.filter((r) => r.status === status).length;
  const summary = {
    total: profiles.length,
    male: profiles.filter((p) => p.gender === "male").length,
    female: profiles.filter((p) => p.gender === "female").length,
    firstMarriage: profiles.filter((p) => displayMarital(p.marital_status) === "First Marriage").length,
    secondMarriage: profiles.filter((p) => displayMarital(p.marital_status) === "Second Marriage").length,
    complete: profiles.filter((p) => p.is_complete === true).length,
    active: profiles.filter((p) => p.status === "active").length,
    visible: profiles.filter((p) => p.is_visible !== false).length,
    managed: profiles.filter((p) => p.is_admin_managed === true).length,
    byTier,
    requestsTotal: requests.length,
    requestsPending: countStatus("pending"),
    requestsPendingAdmin: countStatus("pending_admin"),
    requestsAccepted: countStatus("accepted"),
    requestsRejected: countStatus("rejected") + countStatus("admin_rejected"),
    requestsClosed: countStatus("closed"),
    possibleMatches: matches.length,
  };

  return {
    generatedAt: new Date().toISOString(),
    profiles,
    requests,
    matches,
    summary,
    statsByProfile,
  };
}

export function profileName(p: ReportProfile) {
  return (p.full_name || "").trim() || "Unnamed";
}

function tierLabel(tier: string | null | undefined) {
  return PACKAGE_TIER_SHORT[(tier as PackageTier) ?? "free"] ?? tier ?? "Free";
}

function cityLine(p: ReportProfile) {
  return [p.area, p.current_city_abroad || p.city].filter(Boolean).join(", ");
}

function csvCell(value: unknown) {
  const s = value == null ? "" : String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function profileTable(report: AdminReport): { headers: string[]; rows: unknown[][] } {
  const headers = [
    "Profile ID", "Profile Code", "Name", "Gender", "Age", "DOB", "Relationship", "Marital Status", "Marriage Timeline",
    "Children Details", "Children Count", "Height", "Complexion", "Disability", "Disability Details",
    "Religion", "Sect", "Caste", "Education", "Profession", "Monthly Income", "Country", "Province",
    "City", "Area", "Home City", "Current City (Abroad)", "House", "House Size", "Years at Address",
    "Years in City", "Brothers", "Sisters", "Brothers Married", "Sisters Married",
    "Father Occupation", "Mother Occupation", "Father Birth City", "Mother Birth City",
    "Mobile", "Email", "About You", "Partner Requirements", "Package Tier", "Managed", "Status",
    "Complete", "Visible", "Group (Event ID)", "Created At", "Requests Sent", "Requests Received",
    "Pending", "Connected", "Sent To", "Received From",
  ];
  const rows = report.profiles.map((p) => {
    const st = report.statsByProfile.get(p.id);
    const split = splitProfileComments(p.comments || p.bio || "");
    return [
      p.id, p.profile_code ?? "", profileName(p), p.gender ?? "", ageFrom(p.date_of_birth) ?? "", p.date_of_birth ?? "",
      p.relationship ?? "", displayMarital(p.marital_status), p.marriage_timeline ?? "",
      p.children_details ?? "", p.children_count ?? "", formatHeightCm(p.height_cm) || p.height_cm || "",
      p.complexion ?? "", p.disability ?? "", p.disability_details ?? "",
      p.religion ?? "", p.sect ?? "", p.caste ?? "", p.education ?? "", p.profession ?? "", p.monthly_income ?? "",
      p.country ?? "", p.province ?? "", p.city ?? "", p.area ?? "", p.home_city ?? "", p.current_city_abroad ?? "",
      p.house ?? "", p.house_size ?? "", p.house_years ?? "", p.city_years ?? "",
      p.brothers ?? "", p.sisters ?? "", p.brothers_married ?? "", p.sisters_married ?? "",
      p.father_occupation ?? "", p.mother_occupation ?? "", p.father_birth_city ?? "", p.mother_birth_city ?? "",
      p.mobile ?? "", p.email ?? "", split.about, split.requirements,
      tierLabel(p.package_tier), p.is_admin_managed ? "Yes" : "No", p.status ?? "",
      p.is_complete ? "Yes" : "No", p.is_visible === false ? "No" : "Yes", p.event_id ?? "Main",
      p.created_at ?? "", st?.sent ?? 0, st?.received ?? 0, st?.pending ?? 0, st?.accepted ?? 0,
      st?.sentList ?? "", st?.receivedList ?? "",
    ];
  });
  return { headers, rows };
}

export function reportCsv(type: string, report: AdminReport): { filename: string; body: string; contentType: string } | null {
  const stamp = report.generatedAt.slice(0, 10);
  const make = (name: string, headers: string[], rows: unknown[][]) => ({
    filename: `zoujj-${name}-${stamp}.csv`,
    body: "\uFEFF" + [headers, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n"),
    contentType: "text/csv; charset=utf-8",
  });
  if (type === "profiles") {
    const { headers, rows } = profileTable(report);
    return make("profiles", headers, rows);
  }
  if (type === "requests") {
    const headers = ["Request ID", "From", "From Tier", "From Managed", "To", "To Tier", "To Managed", "Status", "Charged From", "Sent At", "Responded At"];
    const rows = report.requests.map((r) => [
      r.id, r.sender_name ?? "Unnamed", tierLabel(r.sender_tier), r.sender_managed ? "Yes" : "No",
      r.recipient_name ?? "Unnamed", tierLabel(r.recipient_tier), r.recipient_managed ? "Yes" : "No",
      r.status, r.charged_from ?? "", r.created_at ?? "", r.responded_at ?? "",
    ]);
    return make("requests", headers, rows);
  }
  if (type === "matches") {
    const headers = ["Male", "Male Age", "Male Marital", "Male City", "Female", "Female Age", "Female Marital", "Female City", "Package Tier", "Group", "Rule"];
    const rows = report.matches.map(({ male, female }) => [
      profileName(male), ageFrom(male.date_of_birth) ?? "", displayMarital(male.marital_status), cityLine(male),
      profileName(female), ageFrom(female.date_of_birth) ?? "", displayMarital(female.marital_status), cityLine(female),
      tierLabel(male.package_tier), male.event_id ?? "Main",
      "Opposite gender, same tier, same group, no request yet",
    ]);
    return make("possible-matches", headers, rows);
  }
  if (type === "summary") {
    const headers = ["Metric", "Value"];
    const s = report.summary;
    const rows: unknown[][] = [
      ["Generated at", report.generatedAt],
      ["Total profiles", s.total],
      ["Male", s.male],
      ["Female", s.female],
      ["First Marriage", s.firstMarriage],
      ["Second Marriage", s.secondMarriage],
      ["Complete profiles", s.complete],
      ["Active profiles", s.active],
      ["Visible profiles", s.visible],
      ["Managed profiles", s.managed],
      ...Object.entries(s.byTier).map(([tier, n]) => [`Tier: ${tierLabel(tier)}`, n]),
      ["Contact requests total", s.requestsTotal],
      ["Requests pending", s.requestsPending],
      ["Requests awaiting admin", s.requestsPendingAdmin],
      ["Requests accepted/connected", s.requestsAccepted],
      ["Requests rejected", s.requestsRejected],
      ["Requests closed", s.requestsClosed],
      ["Possible matches (same tier/group, no request yet)", s.possibleMatches],
    ];
    return make("summary", headers, rows);
  }
  return null;
}

function xmlEscape(value: unknown) {
  return String(value ?? "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function xmlSheet(name: string, headers: string[], rows: unknown[][]) {
  const rowXml = (cells: unknown[], bold = false) =>
    `<Row>${cells.map((c) => `<Cell${bold ? ' ss:StyleID="sHead"' : ""}><Data ss:Type="String">${xmlEscape(c)}</Data></Cell>`).join("")}</Row>`;
  return `<Worksheet ss:Name="${xmlEscape(name)}"><Table>${rowXml(headers, true)}${rows.map((r) => rowXml(r)).join("")}</Table></Worksheet>`;
}

/** Single Excel-compatible workbook (.xls SpreadsheetML) with 4 sheets. */
export function reportExcelXml(report: AdminReport): string {
  const s = report.summary;
  const summaryRows: unknown[][] = [
    ["Generated at", report.generatedAt],
    ["Total profiles", s.total],
    ["Male", s.male],
    ["Female", s.female],
    ["First Marriage", s.firstMarriage],
    ["Second Marriage", s.secondMarriage],
    ["Complete profiles", s.complete],
    ["Active profiles", s.active],
    ["Visible profiles", s.visible],
    ["Managed profiles", s.managed],
    ...Object.entries(s.byTier).map(([tier, n]) => [`Tier: ${tierLabel(tier)}`, n]),
    ["Contact requests total", s.requestsTotal],
    ["Requests pending", s.requestsPending],
    ["Requests awaiting admin", s.requestsPendingAdmin],
    ["Requests accepted/connected", s.requestsAccepted],
    ["Requests rejected", s.requestsRejected],
    ["Requests closed", s.requestsClosed],
    ["Possible matches (same tier/group, no request yet)", s.possibleMatches],
  ];
  const { headers: profileHeaders, rows: profileRows } = profileTable(report);
  const requestHeaders = ["Request ID", "From", "From Tier", "From Managed", "To", "To Tier", "To Managed", "Status", "Charged From", "Sent At", "Responded At"];
  const requestRows = report.requests.map((r) => [
    r.id, r.sender_name ?? "Unnamed", tierLabel(r.sender_tier), r.sender_managed ? "Yes" : "No",
    r.recipient_name ?? "Unnamed", tierLabel(r.recipient_tier), r.recipient_managed ? "Yes" : "No",
    r.status, r.charged_from ?? "", r.created_at ?? "", r.responded_at ?? "",
  ]);
  const matchHeaders = ["Male", "Male Age", "Male Marital", "Male City", "Female", "Female Age", "Female Marital", "Female City", "Package Tier", "Group", "Rule"];
  const matchRows = report.matches.map(({ male, female }) => [
    profileName(male), ageFrom(male.date_of_birth) ?? "", displayMarital(male.marital_status), cityLine(male),
    profileName(female), ageFrom(female.date_of_birth) ?? "", displayMarital(female.marital_status), cityLine(female),
    tierLabel(male.package_tier), male.event_id ?? "Main", "Opposite gender, same tier, same group, no request yet",
  ]);
  return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
<Styles><Style ss:ID="sHead"><Font ss:Bold="1"/></Style></Styles>
${xmlSheet("Summary", ["Metric", "Value"], summaryRows)}
${xmlSheet("Profiles", profileHeaders, profileRows)}
${xmlSheet("Contact Requests", requestHeaders, requestRows)}
${xmlSheet("Possible Matches", matchHeaders, matchRows)}
</Workbook>`;
}
