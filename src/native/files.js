// Saving a file the person asked for (backup, CSV, calendar). In the browser it downloads;
// in the Android app a download link does nothing, so the file is written to the app's cache
// and handed to the share sheet, where the person picks Drive, Calendar, email and so on.
import { isNative } from "./bridge.js";

/** Returns "downloaded", "shared" or null when the person closed the share sheet. */
export async function saveTextFile(name, text, mime = "text/plain") {
  if (!isNative()) {
    const blob = new Blob([text], { type: mime });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    return "downloaded";
  }
  const { Filesystem, Directory, Encoding } = await import("@capacitor/filesystem");
  const { Share } = await import("@capacitor/share");
  const res = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
  try {
    await Share.share({ title: name, files: [res.uri], dialogTitle: "Guardar ou abrir " + name });
    return "shared";
  } catch (e) {
    if (/cancel/i.test(String(e && e.message))) return null;
    throw e;
  }
}
