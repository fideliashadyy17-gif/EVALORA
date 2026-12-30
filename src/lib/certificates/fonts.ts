import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { readPublicAsset } from "../runtimeAssets";
import fontkit from "@pdf-lib/fontkit";
import type { PDFDocument, PDFFont } from "pdf-lib";

/**
 * Embedded faces for competition certificates.
 *
 * Same vendored DejaVu family the examination papers use (see ../pdfFonts.ts)
 * so certificates print with embedded, license-clean typography instead of
 * depending on the print station having a font installed.
 */

export interface CertificateFonts {
  serif: PDFFont;
  serifBold: PDFFont;
  serifItalic: PDFFont;
  sans: PDFFont;
  sansBold: PDFFont;
}

const FONT_DIR = "pdf-fonts";

function fontDirCandidates(): string[] {
  // process.cwd() is the app root both under `next dev/build` and the test
  // runner, so the vendored family resolves without relying on __dirname
  // (which differs between the CJS bundle and ESM test loader).
  return [
    join(process.cwd(), "src", "lib", FONT_DIR),
    join(process.cwd(), FONT_DIR),
  ];
}

const cache = new Map<string, Promise<Buffer | null>>();

function readFontFile(name: string): Promise<Buffer | null> {
  const cached = cache.get(name);
  if (cached) return cached;
  const promise = (async () => {
    for (const dir of fontDirCandidates()) {
      try {
        return await readFile(join(dir, name));
      } catch {
        /* try the next location */
      }
    }
    // Cloudflare Workers has no disk: the same vendored file is served as a static asset.
    const asset = await readPublicAsset(`${FONT_DIR}/${name}`);
    return asset ? Buffer.from(asset) : null;
  })();
  cache.set(name, promise);
  return promise;
}

/** Embed the certificate faces. Falls back to standard faces if vendored files are missing. */
export async function embedCertificateFonts(pdf: PDFDocument): Promise<CertificateFonts> {
  pdf.registerFontkit(fontkit);
  const [serif, serifBold, serifItalic, sans, sansBold] = await Promise.all([
    readFontFile("DejaVuSerif.ttf"),
    readFontFile("DejaVuSerif-Bold.ttf"),
    readFontFile("DejaVuSerif-Italic.ttf"),
    readFontFile("DejaVuSans.ttf"),
    readFontFile("DejaVuSans-Bold.ttf"),
  ]);

  if (!serif || !serifBold || !serifItalic) {
    const { StandardFonts } = await import("pdf-lib");
    const [regular, bold, italic, regularSans, boldSans] = await Promise.all([
      pdf.embedFont(StandardFonts.TimesRoman),
      pdf.embedFont(StandardFonts.TimesRomanBold),
      pdf.embedFont(StandardFonts.TimesRomanItalic),
      pdf.embedFont(StandardFonts.Helvetica),
      pdf.embedFont(StandardFonts.HelveticaBold),
    ]);
    return { serif: regular, serifBold: bold, serifItalic: italic, sans: regularSans, sansBold: boldSans };
  }

  const subset = true;
  const [regular, bold, italic, regularSans, boldSans] = await Promise.all([
    pdf.embedFont(serif, { subset }),
    pdf.embedFont(serifBold, { subset }),
    pdf.embedFont(serifItalic, { subset }),
    sans ? pdf.embedFont(sans, { subset }) : pdf.embedFont(serif, { subset }),
    sansBold ? pdf.embedFont(sansBold, { subset }) : pdf.embedFont(serifBold, { subset }),
  ]);
  return { serif: regular, serifBold: bold, serifItalic: italic, sans: regularSans, sansBold: boldSans };
}
