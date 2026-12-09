/**
 * Gives a PDF to the person: on a phone that can share files, opens the share sheet (WhatsApp, etc.),
 * and the person chooses where it goes; otherwise it is downloaded. Nothing is sent without their action.
 */
export async function sharePdf(blob: Blob, fileName: string, title: string): Promise<"shared" | "cancelled" | "downloaded"> {
  const file = new File([blob], fileName, { type: "application/pdf" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return "shared";
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return "cancelled";
      // Sharing failed (e.g. not allowed here): fall back to the download.
    }
  }
  downloadPdf(blob, fileName);
  return "downloaded";
}

export function downloadPdf(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
