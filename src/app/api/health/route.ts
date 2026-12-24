import { NextResponse } from "next/server";
import { isGeminiConfigured } from "@/lib/gemini/client";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    geminiConfigured: isGeminiConfigured(),
  });
}
