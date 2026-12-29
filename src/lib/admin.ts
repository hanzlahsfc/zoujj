import "server-only";
import { notFound } from "next/navigation";
import { getMember } from "@/lib/member";

// Admin pages 404 for everyone else (don't reveal the panel exists).
export async function requireAdmin() {
  const m = await getMember();
  if (m.profile?.role !== "admin") notFound();
  return m;
}
