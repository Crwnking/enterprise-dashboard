/**
 * Reading barcodes with the camera. The browser's own reader is used, so nothing is added to the app and no picture
 * leaves the device.
 */
interface Found { rawValue: string }
export interface Reader { detect: (from: HTMLVideoElement) => Promise<Found[]> }
interface ReaderClass { new (o: { formats: string[] }): Reader; getSupportedFormats: () => Promise<string[]> }

/** What is printed on packets, and what shops print themselves. */
const FORMATS = ["ean_13", "ean_8", "upc_a", "code_128"];

/** null = this device can't do it, so the page offers typing instead. */
export async function barcodeReader(): Promise<Reader | null> {
  const Class = (globalThis as { BarcodeDetector?: ReaderClass }).BarcodeDetector;
  if (!Class || !navigator.mediaDevices?.getUserMedia) return null;
  try {
    const formats = (await Class.getSupportedFormats()).filter((f) => FORMATS.includes(f));
    return formats.includes("ean_13") ? new Class({ formats }) : null;
  } catch { return null; }
}

/** True only when the camera was allowed before, so the page never asks for it by itself. */
export async function cameraAllowed(): Promise<boolean> {
  try { return (await navigator.permissions.query({ name: "camera" as PermissionName })).state === "granted"; } catch { return false; }
}

export type Trouble = "refused" | "none" | "busy" | "cant";
const troubleOf = (e: unknown): Trouble => {
  const name = e instanceof Error || e instanceof DOMException ? e.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "refused";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "none";
  return "busy";
};

const EVERY = 120, GIVE_UP = 25;

/**
 * Shows the back camera in `video` and calls `onCode` once, for a code read the same twice running. Call what it
 * returns to switch the camera off, which works even while it is still starting.
 */
export function watch(video: HTMLVideoElement, reader: Reader, on: { ready: () => void; several: (yes: boolean) => void; code: (c: string) => void; trouble: (t: Trouble) => void }): () => void {
  let over = false, stream: MediaStream | null = null, timer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => {
    over = true;
    clearTimeout(timer);
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    video.srcObject = null;
  };
  const fail = (t: Trouble) => { if (!over) { stop(); on.trouble(t); } };
  void (async () => {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } } });
      if (over) { s.getTracks().forEach((t) => t.stop()); return; }
      stream = s;
      s.getVideoTracks().forEach((t) => { t.onended = () => fail("busy"); });
      video.srcObject = s;
      await video.play();
    } catch (e) { fail(troubleOf(e)); return; }
    if (over) return;
    on.ready();
    let last = "", failed = 0;
    const look = async () => {
      let codes: string[] = [];
      try { codes = [...new Set((await reader.detect(video)).map((f) => f.rawValue.trim()).filter(Boolean))]; failed = 0; } catch { failed++; }
      if (over) return;
      if (failed >= GIVE_UP) { fail("cant"); return; }
      on.several(codes.length > 1);
      const one = codes.length === 1 ? codes[0]! : "";
      if (one && one === last) { stop(); on.code(one); return; }
      last = one;
      timer = setTimeout(() => void look(), EVERY);
    };
    void look();
  })();
  return stop;
}
