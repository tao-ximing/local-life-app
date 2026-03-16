import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { NextResponse } from "next/server";

import { listUploadedFiles, saveUploadedFile } from "@/lib/server/queries";

const uploadDir = path.join(process.cwd(), "uploads");

export async function GET() {
  return NextResponse.json({ files: await listUploadedFiles() });
}

export async function POST(request: Request) {
  const formData = await request.formData();
  const files = formData.getAll("files").filter((entry): entry is File => entry instanceof File);

  if (files.length === 0) {
    return NextResponse.json({ message: "Choose at least one file to upload." }, { status: 400 });
  }

  await mkdir(uploadDir, { recursive: true });

  for (const file of files) {
    const extension = path.extname(file.name);
    const fileId = randomUUID();
    const storedName = `${fileId}${extension}`;
    const relativePath = path.join("uploads", storedName);
    const absolutePath = path.join(process.cwd(), relativePath);
    const arrayBuffer = await file.arrayBuffer();

    await writeFile(absolutePath, Buffer.from(arrayBuffer));
    await saveUploadedFile({
      id: fileId,
      originalName: file.name,
      storedName,
      relativePath,
      mimeType: file.type || "application/octet-stream",
      fileSize: file.size,
      bucket: "files",
    });
  }

  return NextResponse.json({ success: true, files: await listUploadedFiles() });
}
