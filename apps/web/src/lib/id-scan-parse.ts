export type IdScanResult = {
  idType?: 'ID_CARD' | 'PASSPORT' | 'DRIVER_LICENSE' | 'OTHER';
  idNumber?: string;
  fullName?: string;
  phone?: string;
  rawText: string;
};

function cleanMrzLine(line: string) {
  return line.toUpperCase().replace(/[^A-Z0-9<]/g, '');
}

function mrzName(chunk: string) {
  return chunk
    .replace(/</g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseTd3(lines: string[]): IdScanResult | null {
  const l1 = lines.find((line) => line.startsWith('P') && line.length >= 40);
  const l2 = lines.find((line) => /^[A-Z0-9<]{9}/.test(line) && line !== l1 && line.length >= 28);
  if (!l1 || !l2) return null;
  const names = l1.slice(5).split('<<');
  const surname = mrzName(names[0] ?? '');
  const given = mrzName(names[1] ?? '');
  const idNumber = l2.slice(0, 9).replace(/</g, '');
  if (!idNumber) return null;
  return {
    idType: 'PASSPORT',
    idNumber,
    fullName: `${given} ${surname}`.trim(),
    rawText: lines.join('\n'),
  };
}

function parseTd1(lines: string[]): IdScanResult | null {
  const l1 = lines.find((line) => /^(I|A|C)/.test(line) && line.length >= 28);
  const l3 = lines.find((line) => line.includes('<<') && line !== l1);
  if (!l1) return null;
  const idNumber = l1.slice(5, 14).replace(/</g, '');
  if (!idNumber) return null;
  const names = (l3 ?? '').split('<<');
  const surname = mrzName(names[0] ?? '');
  const given = mrzName(names[1] ?? '');
  return {
    idType: 'ID_CARD',
    idNumber,
    fullName: `${given} ${surname}`.trim() || undefined,
    rawText: lines.join('\n'),
  };
}

function extractPhone(text: string) {
  const match = text.replace(/[^\d+]/g, ' ').match(/(?:\+|00)?\d[\d\s]{8,16}\d/);
  if (!match) return undefined;
  const digits = match[0].replace(/[^\d+]/g, '');
  return digits.length >= 10 ? digits : undefined;
}

function extractIdNumber(text: string) {
  const compact = text.toUpperCase();
  const labeled = compact.match(
    /(?:ID|NO|NUMBER|KIMLIK|KİMLİK|PASSPORT|PASSAPORT|BELGE)[^\nA-Z0-9]{0,12}([A-Z0-9]{6,14})/,
  );
  if (labeled?.[1]) return labeled[1];
  const candidates = compact.match(/\b[A-Z0-9]{8,14}\b/g) ?? [];
  const ranked = candidates
    .filter((value) => /\d/.test(value))
    .sort((a, b) => b.length - a.length);
  return ranked[0];
}

export function parseIdScanText(rawText: string): IdScanResult {
  const text = rawText.replace(/\r/g, '\n');
  const mrzLines = text
    .split('\n')
    .map(cleanMrzLine)
    .filter((line) => line.length >= 28 && (line.includes('<') || /^[A-Z0-9]{28,}$/.test(line)));

  const mrz = parseTd3(mrzLines) ?? parseTd1(mrzLines);
  if (mrz?.idNumber) {
    return { ...mrz, phone: extractPhone(text), rawText: text };
  }

  const idNumber = extractIdNumber(text);
  const looksPassport = /PASSPORT|PASSAPORT|P</i.test(text);
  return {
    idType: looksPassport ? 'PASSPORT' : idNumber ? 'ID_CARD' : undefined,
    idNumber,
    phone: extractPhone(text),
    rawText: text,
  };
}
