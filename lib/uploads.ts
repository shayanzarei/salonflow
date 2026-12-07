import { NextResponse } from "next/server";

export const UPLOAD_PURPOSES = [
  "profile",
  "gallery",
  "branding",
  "logo",
  "service",
  "other",
] as const;

export type UploadPurpose = (typeof UPLOAD_PURPOSES)[number];

export function parseUploadPurpose(
  value: FormDataEntryValue | string | null | undefined
): UploadPurpose | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  return (UPLOAD_PURPOSES as readonly string[]).includes(normalized)
    ? (normalized as UploadPurpose)
    : null;
}

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};

function sniffMatchesMime(bytes: Uint8Array, mime: string): boolean {
  const ascii = (start: number, len: number) =>
    String.fromCharCode(...bytes.subarray(start, start + len));

  switch (mime) {
    case "image/jpeg":
      return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    case "image/png":
      return (
        bytes[0] === 0x89 &&
        ascii(1, 3) === "PNG" &&
        bytes[4] === 0x0d &&
        bytes[5] === 0x0a
      );
    case "image/gif":
      return ascii(0, 4) === "GIF8";
    case "image/webp":
      return ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP";
    case "image/avif":
      return ascii(4, 4) === "ftyp" && /avi[fs]/.test(ascii(8, 4));
    default:
      return false;
  }
}

/**
 * Validate an uploaded image (MIME allow-list, size cap, magic bytes) and push
 * it to Vercel Blob under `pathPrefix`. Callers are responsible for
 * authentication/authorisation and for building a tenant-scoped `pathPrefix`.
 */
export async function storeValidatedImage(
  file: File,
  pathPrefix: string
): Promise<NextResponse> {
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (!token) {
    return NextResponse.json(
      { error: "Storage not configured — BLOB_READ_WRITE_TOKEN is missing." },
      { status: 500 }
    );
  }

  const ext = MIME_TO_EXT[file.type];
  if (!ext) {
    return NextResponse.json(
      { error: "Only JPEG, PNG, WebP, GIF, and AVIF images are allowed" },
      { status: 400 }
    );
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json(
      { error: "Image must be under 10 MB" },
      { status: 400 }
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (buffer.length > MAX_UPLOAD_BYTES) {
    return NextResponse.json(
      { error: "Image must be under 10 MB" },
      { status: 400 }
    );
  }
  if (!sniffMatchesMime(buffer, file.type)) {
    return NextResponse.json(
      { error: "File contents do not match the declared image type" },
      { status: 400 }
    );
  }

  const pathname = `${pathPrefix}/${Date.now()}-${Math.random()
    .toString(36)
    .slice(2)}.${ext}`;

  // addRandomSuffix=0 because the filename already carries its own random part.
  const blobUrl = `https://blob.vercel-storage.com/${pathname}?access=public&addRandomSuffix=0`;
  let blobRes: Response;
  try {
    blobRes = await fetch(blobUrl, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": file.type,
      },
      body: buffer,
    });
  } catch (err) {
    console.error("[upload] fetch to Vercel Blob failed:", err);
    return NextResponse.json(
      { error: "Could not reach storage service." },
      { status: 502 }
    );
  }

  const responseText = await blobRes.text();
  if (!blobRes.ok) {
    console.error("[upload] Vercel Blob error", blobRes.status, responseText);
    return NextResponse.json(
      { error: "Storage error. Please try again." },
      { status: 502 }
    );
  }

  let blob: { url?: string; downloadUrl?: string };
  try {
    blob = JSON.parse(responseText);
  } catch {
    console.error("[upload] unexpected non-JSON response:", responseText);
    return NextResponse.json(
      { error: "Unexpected response from storage." },
      { status: 502 }
    );
  }

  const url = blob.url ?? blob.downloadUrl;
  if (!url) {
    console.error("[upload] no url in blob response:", blob);
    return NextResponse.json(
      { error: "Storage did not return a URL." },
      { status: 502 }
    );
  }

  return NextResponse.json({ url });
}
