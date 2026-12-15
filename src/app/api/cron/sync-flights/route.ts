import type { NextRequest, NextResponse } from "next/server";
import { createFlightSyncHandler } from "@/lib/flights/sync-worker";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const handleSyncFlights = createFlightSyncHandler();

export async function GET(request: NextRequest): Promise<NextResponse> {
  return handleSyncFlights(request);
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  return handleSyncFlights(request);
}
