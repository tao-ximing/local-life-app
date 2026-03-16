import { readFile, unlink } from "node:fs/promises";
import path from "node:path";

import { NextResponse } from "next/server";

import { deleteUploadedFile, getUploadedFile } from "@/lib/server/queries";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const file = await getUploadedFile(id);

  if (!file) {
    return NextResponse.json({ message: "File not found." }, { status: 404 });
  }

  const absolutePath = path.join(process.cwd(), file.relativePath);
  const buffer = await readFile(absolutePath).catch(() => null);

  if (!buffer) {
    return NextResponse.json({ message: "Stored file is missing." }, { status: 404 });
  }

  const url = new URL(request.url);
  const download = url.searchParams.get("download") === "1";

  return new NextResponse(buffer, {
    headers: {
      "Content-Type": file.mimeType,
      "Content-Length": file.fileSize.toString(),
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${encodeURIComponent(file.originalName)}"`,
    },
  });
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

  const absolutePath = path.join(process.cwd(), file.relativePath);

  await unlink(absolutePath).catch(() => null);
  await deleteUploadedFile(id);

  return NextResponse.json({ success: true });
}
