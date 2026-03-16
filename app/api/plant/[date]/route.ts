import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json(
    {
      message: "Plant journal has been replaced by fitness records.",
      redirectTo: "/api/fitness",
    },
    { status: 410 },
  );
}

export async function PUT() {
  return NextResponse.json(
    {
      message: "Plant journal has been replaced by fitness records.",
      redirectTo: "/api/fitness",
    },
    { status: 410 },
  );
}
