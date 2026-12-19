import { supabase } from "@/integrations/supabase/client";

const BUCKET = "odometer-photos";

/**
 * Uploads a compressed odometer photo data URL to Supabase Storage (`odometer-photos` bucket).
 * Falls back to returning the data URL if the bucket is not yet created or upload fails.
 */
export async function uploadOdometerPhoto(
  folderKey: string,
  kind: "start" | "end",
  dataUrl: string
): Promise<string> {
  if (!dataUrl || !dataUrl.startsWith("data:")) return dataUrl;
  try {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const safeFolder = folderKey.replace(/[^a-zA-Z0-9_-]/g, "_");
    const path = `${safeFolder}/${kind}-${Date.now()}.jpg`;
    const { data, error } = await supabase.storage
      .from(BUCKET)
      .upload(path, blob, { contentType: "image/jpeg", upsert: true });
    if (error || !data?.path) {
      return dataUrl;
    }
    const { data: pub } = supabase.storage.from(BUCKET).getPublicUrl(data.path);
    return pub?.publicUrl || dataUrl;
  } catch {
    return dataUrl;
  }
}

/**
 * Deletes odometer photo objects from Supabase Storage once admin verifies the trip.
 */
export async function deleteOdometerPhotosFromStorage(
  urls: Array<string | null | undefined>
): Promise<void> {
  const marker = `/${BUCKET}/`;
  const paths = urls
    .filter((u): u is string => Boolean(u && !u.startsWith("data:")))
    .map((u) => {
      const idx = u.indexOf(marker);
      if (idx === -1) return null;
      return decodeURIComponent(u.slice(idx + marker.length).split("?")[0] || "");
    })
    .filter((p): p is string => Boolean(p));

  if (paths.length === 0) return;
  try {
    await supabase.storage.from(BUCKET).remove(paths);
  } catch {
    // Ignore storage cleanup errors so DB verification still completes
  }
}
