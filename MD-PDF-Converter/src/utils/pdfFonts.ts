import * as pdfMakeNamespace from 'pdfmake';
import type { TFontDictionary, TVirtualFileSystem } from 'pdfmake/interfaces';

import dejaVuSansBoldObliqueUrl from 'dejavu-fonts-ttf/ttf/DejaVuSans-BoldOblique.ttf?url';
import dejaVuSansBoldUrl from 'dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf?url';
import dejaVuSansObliqueUrl from 'dejavu-fonts-ttf/ttf/DejaVuSans-Oblique.ttf?url';
import dejaVuSansUrl from 'dejavu-fonts-ttf/ttf/DejaVuSans.ttf?url';

import dejaVuSansMonoBoldObliqueUrl from 'dejavu-fonts-ttf/ttf/DejaVuSansMono-BoldOblique.ttf?url';
import dejaVuSansMonoBoldUrl from 'dejavu-fonts-ttf/ttf/DejaVuSansMono-Bold.ttf?url';
import dejaVuSansMonoObliqueUrl from 'dejavu-fonts-ttf/ttf/DejaVuSansMono-Oblique.ttf?url';
import dejaVuSansMonoUrl from 'dejavu-fonts-ttf/ttf/DejaVuSansMono.ttf?url';

export type PdfMakeApi = typeof pdfMakeNamespace;

const FONT_ASSETS: Record<string, string> = {
  'DejaVuSans.ttf': dejaVuSansUrl,
  'DejaVuSans-Bold.ttf': dejaVuSansBoldUrl,
  'DejaVuSans-Oblique.ttf': dejaVuSansObliqueUrl,
  'DejaVuSans-BoldOblique.ttf': dejaVuSansBoldObliqueUrl,
  'DejaVuSansMono.ttf': dejaVuSansMonoUrl,
  'DejaVuSansMono-Bold.ttf': dejaVuSansMonoBoldUrl,
  'DejaVuSansMono-Oblique.ttf': dejaVuSansMonoObliqueUrl,
  'DejaVuSansMono-BoldOblique.ttf': dejaVuSansMonoBoldObliqueUrl,
};

export const PDF_FONT_FAMILIES: TFontDictionary = {
  DejaVuSans: {
    normal: 'DejaVuSans.ttf',
    bold: 'DejaVuSans-Bold.ttf',
    italics: 'DejaVuSans-Oblique.ttf',
    bolditalics: 'DejaVuSans-BoldOblique.ttf',
  },
  DejaVuSansMono: {
    normal: 'DejaVuSansMono.ttf',
    bold: 'DejaVuSansMono-Bold.ttf',
    italics: 'DejaVuSansMono-Oblique.ttf',
    bolditalics: 'DejaVuSansMono-BoldOblique.ttf',
  },
};

export const PDF_BODY_FONT = 'DejaVuSans';
export const PDF_MONO_FONT = 'DejaVuSansMono';

let fontsLoadPromise: Promise<PdfMakeApi> | null = null;

/**
 * Resolves the runtime pdfmake singleton regardless of CJS/ESM interop wrapping.
 */
export function getPdfMake(): PdfMakeApi {
  const defaultExport = (pdfMakeNamespace as unknown as { default?: PdfMakeApi }).default;
  if (defaultExport && typeof defaultExport.createPdf === 'function') {
    return defaultExport;
  }

  if (typeof pdfMakeNamespace.createPdf === 'function') {
    return pdfMakeNamespace;
  }

  throw new Error('Unable to initialize pdfmake PDF engine.');
}

async function fetchFontBytes(vfsName: string, assetUrl: string): Promise<[string, Uint8Array]> {
  const response = await fetch(assetUrl);
  if (!response.ok) {
    throw new Error(`Failed to load PDF font "${vfsName}" (${response.status}).`);
  }
  const buffer = await response.arrayBuffer();
  return [vfsName, new Uint8Array(buffer)];
}

/**
 * Lazily fetches and registers Unicode-capable sans and monospace TrueType fonts
 * into pdfmake's virtual filesystem once per session.
 */
export async function ensurePdfFontsLoaded(): Promise<PdfMakeApi> {
  if (!fontsLoadPromise) {
    fontsLoadPromise = (async () => {
      const pdfMake = getPdfMake();
      const entries = await Promise.all(
        Object.entries(FONT_ASSETS).map(([vfsName, assetUrl]) =>
          fetchFontBytes(vfsName, assetUrl)
        )
      );

      const vfs: TVirtualFileSystem = {};
      for (const [vfsName, bytes] of entries) {
        vfs[vfsName] = { data: bytes };
      }

      pdfMake.addVirtualFileSystem(vfs);
      pdfMake.setFonts(PDF_FONT_FAMILIES);
      return pdfMake;
    })().catch((err) => {
      fontsLoadPromise = null;
      throw err;
    });
  }

  return fontsLoadPromise;
}
