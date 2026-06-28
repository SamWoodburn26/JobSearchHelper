import { NextResponse } from "next/server";
import { getAllSourceStatuses, getActiveSources } from "@/lib/job-sources";

export async function GET() {
  const sources = getAllSourceStatuses();
  const active = getActiveSources().map((s) => s.id);

  return NextResponse.json({
    sources,
    activeSources: active,
    usingMockFallback: active.length === 1 && active[0] === "mock",
  });
}
