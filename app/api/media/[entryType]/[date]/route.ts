import { NextResponse } from "next/server";

import { isValidDateKey } from "@/lib/date";
import { listEntryMedia } from "@/lib/server/queries";
import { persistUploads, readUploadForm, UploadError } from "@/lib/server/uploads";
import type { EntryType } from "@/lib/types";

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

  try {
    const images = await readUploadForm(request, "images", { imagesOnly: true });
    await persistUploads(images, { bucket: "entry", recordDate: date, entryType });
  } catch (error) {
    if (error instanceof UploadError) {
      return NextResponse.json({ message: error.message }, { status: error.status });
    }

    throw error;
  }

  return NextResponse.json({ media: await listEntryMedia(date, entryType) });
}
