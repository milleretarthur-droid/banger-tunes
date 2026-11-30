import { NextResponse, type NextRequest } from "next/server";
import { getYoutubeInfo } from "@/lib/youtube-info";
import { clientIp, tooManyRequests } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  if (tooManyRequests(clientIp(req))) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  try {
    const info = await getYoutubeInfo(req.nextUrl.searchParams.get("url") ?? "");
    if (!info) return NextResponse.json({ error: "not_found" }, { status: 404 });
    return NextResponse.json(info, { headers: { "Cache-Control": "public, s-maxage=600" } });
  } catch {
    return NextResponse.json({ error: "unavailable" }, { status: 502 });
  }
}
