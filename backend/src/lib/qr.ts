import QRCode from 'qrcode';

/** Matriks QR (true = modul gelap) untuk digambar sebagai kotak di PDF. */
export function qrMatrix(text: string): boolean[][] {
  const qr = QRCode.create(text, { errorCorrectionLevel: 'M' });
  const size = qr.modules.size;
  const data = qr.modules.data;
  const m: boolean[][] = [];
  for (let r = 0; r < size; r++) {
    const row: boolean[] = [];
    for (let c = 0; c < size; c++) row.push(Boolean(data[r * size + c]));
    m.push(row);
  }
  return m;
}
