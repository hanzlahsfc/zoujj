import { createClient } from "@/lib/supabase/server";
import { loadAdminReport, reportCsv, reportExcelXml } from "@/lib/admin-report";

export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const { data: me } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (me?.role !== "admin") return new Response("Forbidden", { status: 403 });

  const url = new URL(request.url);
  const type = (url.searchParams.get("type") || "excel").toLowerCase();
  let report;
  try {
    report = await loadAdminReport(supabase);
  } catch (err) {
    return new Response(err instanceof Error ? err.message : "Report failed", { status: 500 });
  }

  const headersBase = { "Cache-Control": "no-store" };
  if (type === "excel") {
    return new Response(reportExcelXml(report), {
      headers: {
        ...headersBase,
        "Content-Type": "application/vnd.ms-excel; charset=utf-8",
        "Content-Disposition": `attachment; filename="zoujj-report-${report.generatedAt.slice(0, 10)}.xls"`,
      },
    });
  }
  const csv = reportCsv(type, report);
  if (!csv) return new Response("Unknown report type", { status: 400 });
  return new Response(csv.body, {
    headers: {
      ...headersBase,
      "Content-Type": csv.contentType,
      "Content-Disposition": `attachment; filename="${csv.filename}"`,
    },
  });
}
