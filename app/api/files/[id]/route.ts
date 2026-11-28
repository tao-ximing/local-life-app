import { NextResponse } from "next/server";

import { getUploadedFile } from "@/lib/server/queries";
import { buildFileResponse, deleteStoredUpload } from "@/lib/server/uploads";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const file = await getUploadedFile(id);

  if (!file) {
    return NextResponse.json({ message: "File not found." }, { status: 404 });
  }

  const download = new URL(request.url).searchParams.get("download") === "1";
  const response = await buildFileResponse(file, download);

  return response ?? NextResponse.json({ message: "Stored file is missing." }, { status: 404 });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const file = await getUploadedFile(id);

  if (!file) {
    return NextResponse.json({ message: "File not found." }, { status: 404 });
  }

  // Throws (→ 500, record and file kept) on anything other than "file already gone".
  await deleteStoredUpload(id, file.storedName);

  return NextResponse.json({ success: true });
}
