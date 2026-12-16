import type { NextRequest, NextResponse } from "next/server";
import { createHotelSyncHandler } from "@/lib/hotels/sync-worker";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const handleSyncHotels = createHotelSyncHandler();

export async function GET(request: NextRequest): Promise<NextResponse> {
  return handleSyncHotels(request);
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  return handleSyncHotels(request);
}
