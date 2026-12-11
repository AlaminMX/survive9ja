import { toBlob } from "html-to-image";

export type CertificateFormat = "png" | "pdf";

export async function downloadCertificate(paper: HTMLElement, format: CertificateFormat) {
  const staging = document.createElement("div");
  staging.className = "profile-certificate-export";
  staging.setAttribute("aria-hidden", "true");
  const copy = paper.cloneNode(true) as HTMLElement;
  staging.append(copy);
  document.body.append(staging);

  let image: Blob | null;
  try {
    await document.fonts.ready;
    const name = copy.querySelector("h2");
    if (name && name.scrollWidth > name.clientWidth) {
      const fontSize = Number.parseFloat(getComputedStyle(name).fontSize);
      name.style.fontSize = `${fontSize * name.clientWidth / name.scrollWidth}px`;
    }
    image = await toBlob(copy, {
      width: 1080,
      height: 764,
      pixelRatio: 2,
      preferredFontFormat: "woff2",
    });
  } finally {
    staging.remove();
  }
  if (!image) throw Error("The certificate image could not be created.");

  let file = image;
  if (format === "pdf") {
    const { PDFDocument } = await import("pdf-lib");
    const pdf = await PDFDocument.create();
    const artwork = await pdf.embedPng(await image.arrayBuffer());
    const page = pdf.addPage([792, 792 * 764 / 1080]);
    const { width, height } = page.getSize();
    page.drawImage(artwork, { x: 0, y: 0, width, height });
    file = new Blob([Uint8Array.from(await pdf.save())], { type: "application/pdf" });
  }

  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = "survive9ja-certificate." + format;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}
