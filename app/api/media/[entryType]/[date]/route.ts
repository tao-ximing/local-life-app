import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { NextResponse } from "next/server";

import { isValidDateKey } from "@/lib/date";
import { listEntryMedia, saveUploadedFile } from "@/lib/server/queries";
import type { EntryType } from "@/lib/types";

const uploadDir = path.join(process.cwd(), "uploads");
const entryTypes = new Set<string>(["diary", "diet", "fitness"]);

function isEntryType(value: string): value is EntryType {
  return entryTypes.has(value);
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ entryType: string; date: string }> },
) {
  const { entryType, date } = await params;

  if (!isEntryType(entryType) || !isValidDateKey(date)) {
    return NextResponse.json({ message: "Invalid media target." }, { status: 400 });
  }

  return NextResponse.json({ media: await listEntryMedia(date, entryType) });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ entryType: string; date: string }> },
) {
  const { entryType, date } = await params;

  if (!isEntryType(entryType) || !isValidDateKey(date)) {
    return NextResponse.json({ message: "Invalid media target." }, { status: 400 });
  }

  const formData = await request.formData();
  const images = formData.getAll("images").filter((entry): entry is File => entry instanceof File);

  if (images.length === 0) {
    return NextResponse.json({ message: "Choose at least one image." }, { status: 400 });
  }

  await mkdir(uploadDir, { recursive: true });

  for (const image of images) {
    if (!image.type.startsWith("image/")) {
      return NextResponse.json({ message: "Only image files are supported here." }, { status: 400 });
    }

    const extension = path.extname(image.name);
    const fileId = randomUUID();
    const storedName = `${fileId}${extension}`;
    const relativePath = path.join("uploads", storedName);
    const absolutePath = path.join(process.cwd(), relativePath);
    const arrayBuffer = await image.arrayBuffer();

    await writeFile(absolutePath, Buffer.from(arrayBuffer));
    await saveUploadedFile({
      id: fileId,
      originalName: image.name,
      storedName,
      relativePath,
      mimeType: image.type,
      fileSize: image.size,
      bucket: "entry",
      recordDate: date,
      entryType,
    });
  }

  return NextResponse.json({ media: await listEntryMedia(date, entryType) });
}
