import { isAppleTouch, isInstalled } from "@/lib/install/device";

/** "blocked": the press that asked was too long ago for a share. The file is ready, so one more press
 *  sends it — the caller says so. */
export type SaveOutcome = "saved" | "cancelled" | "blocked";

/**
 * Give the person a file. EVERY download in the app goes through here, never through its own
 * `<a download>`: in an Eve opened from an iPhone's home screen that link leads to a preview with no way
 * back, and only closing the app gets out of it (WebKit bugs 231892, 236943, 290847). There the file goes
 * to the share sheet instead, which has "save to Files" in it.
 */
export async function saveFile(file: File): Promise<SaveOutcome> {
  if (isInstalled() && isAppleTouch() && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return "saved";
    } catch (e) {
      const name = e instanceof DOMException ? e.name : "";
      if (name === "AbortError") return "cancelled";
      if (name === "NotAllowedError") return "blocked";
      throw e;
    }
  }
  const url = URL.createObjectURL(file);
  // In the document while it is clicked, and the URL kept a while after: some browsers cancel a download
  // whose link is detached or already revoked.
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  a.style.display = "none";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return "saved";
}
