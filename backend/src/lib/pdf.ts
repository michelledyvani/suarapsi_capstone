/**
 * Penghasil PDF minimal (satu halaman, teks) tanpa dependensi.
 * Cukup untuk laporan dashboard + checksum. Teks difold ke ASCII (WinAnsi).
 */
function asciiFold(s: string): string {
  return s
    .replace(/[≥]/g, '>=').replace(/[≤]/g, '<=').replace(/[÷]/g, '/').replace(/[×]/g, 'x')
    .replace(/[–—]/g, '-').replace(/[…]/g, '...').replace(/[“”]/g, '"').replace(/[‘’]/g, "'")
    .replace(/[^\x20-\x7e]/g, '?');
}
function escapePdf(s: string): string {
  return asciiFold(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function assemble(content: string): Buffer {
  const contentBuf = Buffer.from(content, 'latin1');
  const objects: string[] = [
    '<</Type/Catalog/Pages 2 0 R>>',
    '<</Type/Pages/Kids[3 0 R]/Count 1>>',
    '<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 4 0 R>>>>/Contents 5 0 R>>',
    '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>',
    `<</Length ${contentBuf.length}>>\nstream\n${content}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(pdf, 'latin1'));
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefPos = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) pdf += `${String(off).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${xrefPos}\n%%EOF`;
  return Buffer.from(pdf, 'latin1');
}

/** Gambar matriks QR sebagai kotak hitam di koordinat PDF (origin kiri-bawah). */
function qrOps(matrix: boolean[][], originX: number, topY: number, moduleSize: number): string {
  const ops: string[] = ['0 0 0 rg'];
  for (let r = 0; r < matrix.length; r++) {
    for (let c = 0; c < matrix[r]!.length; c++) {
      if (!matrix[r]![c]) continue;
      const x = originX + c * moduleSize;
      const y = topY - (r + 1) * moduleSize;
      ops.push(`${x} ${y.toFixed(2)} ${moduleSize} ${moduleSize} re f`);
    }
  }
  return ops.join('\n');
}

export function buildSimplePdf(title: string, lines: string[]): Buffer {
  const content =
    `BT /F1 16 Tf 50 800 Td 18 TL (${escapePdf(title)}) Tj T* T* /F1 11 Tf\n` +
    lines.map((l) => `(${escapePdf(l)}) Tj T*`).join('\n') +
    `\nET`;
  return assemble(content);
}

/** PDF surat dengan QR verifikasi digambar sebagai vektor (tanpa embed gambar). */
export function buildLetterPdf(title: string, lines: string[], qr: boolean[][]): Buffer {
  const text =
    `BT /F1 16 Tf 50 800 Td 18 TL (${escapePdf(title)}) Tj T* T* /F1 11 Tf\n` +
    lines.map((l) => `(${escapePdf(l)}) Tj T*`).join('\n') +
    `\nET`;
  const qrPart = qrOps(qr, 400, 790, 3.2);
  return assemble(`${text}\n${qrPart}`);
}

