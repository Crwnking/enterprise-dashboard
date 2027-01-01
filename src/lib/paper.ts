/** Printing and saving a file, both on this device. */
export const printPage = () => window.print();

/** Into the downloads folder. Rejects if the browser can't make the file. */
export async function saveFile(name: string, type: string, bytes: Uint8Array<ArrayBuffer>) {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
