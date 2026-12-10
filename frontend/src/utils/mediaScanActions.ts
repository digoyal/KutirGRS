/** Download / print uploaded media scans (images or PDF) via same-origin /media URLs. */

export function scanDownloadFilename(
  nameStem: string,
  scanPath: string,
  examId?: number,
): string {
  const ext = scanPath.includes(".") ? scanPath.slice(scanPath.lastIndexOf(".")) : "";
  const idPart = examId != null ? `-${examId}` : "";
  return `${nameStem}${idPart}${ext}`;
}

export async function downloadMediaUrl(url: string, filename: string): Promise<void> {
  const res = await fetch(url, { credentials: "same-origin" });
  if (!res.ok) throw new Error("Download failed");
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  try {
    const a = document.createElement("a");
    a.href = objectUrl;
    a.download = filename;
    a.rel = "noopener";
    a.click();
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function printMediaUrl(
  url: string,
  options: { title: string; isPdf: boolean },
): Promise<void> {
  const res = await fetch(url, { credentials: "same-origin" });
  if (!res.ok) throw new Error("Print failed");
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const w = window.open("", "_blank");
  if (!w) {
    URL.revokeObjectURL(objectUrl);
    throw new Error("Pop-up blocked");
  }

  const cleanup = () => URL.revokeObjectURL(objectUrl);

  if (options.isPdf) {
    w.document.write(
      `<html><head><title>${options.title}</title></head>` +
        `<body style="margin:0"><iframe src="${objectUrl}" style="border:0;width:100%;height:100vh"></iframe></body></html>`,
    );
    w.document.close();
    window.setTimeout(() => {
      w.focus();
      w.print();
      w.onafterprint = cleanup;
    }, 600);
    return;
  }

  w.document.write(
    `<html><head><title>${options.title}</title></head>` +
      `<body style="margin:0;display:flex;justify-content:center;align-items:flex-start">` +
      `<img src="${objectUrl}" alt="" style="max-width:100%;height:auto" ` +
      `onload="window.focus();window.print()" /></body></html>`,
  );
  w.document.close();
  w.onafterprint = cleanup;
}