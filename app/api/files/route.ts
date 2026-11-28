import { NextResponse } from "next/server";

import { listUploadedFiles } from "@/lib/server/queries";
import { persistUploads, readUploadForm, UploadError } from "@/lib/server/uploads";

export async function GET() {
  return NextResponse.json({ files: await listUploadedFiles() });
}

export async function POST(request: Request) {
  try {
    const files = await readUploadForm(request, "files", { imagesOnly: false });
    await persistUploads(files, { bucket: "files" });
  } catch (error) {
    if (error instanceof UploadError) {
      return NextResponse.json({ message: error.message }, { status: error.status });
    }

    throw error;
  }

  return NextResponse.json({ success: true, files: await listUploadedFiles() });
}
