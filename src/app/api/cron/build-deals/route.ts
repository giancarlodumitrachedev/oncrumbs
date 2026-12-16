import type { NextRequest, NextResponse } from "next/server";
import { createBuildDealsHandler } from "@/lib/deals/matrix-builder";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const handleBuildDeals = createBuildDealsHandler();

export async function GET(request: NextRequest): Promise<NextResponse> {
  return handleBuildDeals(request);
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  return handleBuildDeals(request);
}
