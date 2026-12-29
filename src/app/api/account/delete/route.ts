import { NextResponse } from "next/server";

// Account self-deletion is disabled per client request (migration 047 also
// revoked the delete_my_account RPC from members). Admin deletion remains
// available via /admin.
export async function POST() {
  return NextResponse.json({ error: "Account deletion is disabled. Please contact the ZOUJJ team." }, { status: 403 });
}
