import { PDFParse } from 'pdf-parse';

export interface DiagramInverterCandidate {
  manufacturer: string;
  model: string;
  dc_capacity_kwp: number | null;
}

export interface DiagramImportPreview {
  client_name: string | null;
  inverters: DiagramInverterCandidate[];
}

export class DiagramTextNotFoundError extends Error {
  constructor() {
    super('O PDF não contém texto pesquisável. Preencha os dados manualmente.');
    this.name = 'DiagramTextNotFoundError';
  }
}

function nextNonEmptyLine(lines: string[], start: number): string | null {
  for (let index = start; index < lines.length; index += 1) {
    if (lines[index]) return lines[index];
  }
  return null;
}

function valueAfterLabel(line: string, label: string): string | null {
  const match = line.match(new RegExp(`^${label}\\s*:\\s*(.+)$`, 'i'));
  return match?.[1]?.trim() || null;
}

function parseKilowatts(value: string): number | null {
  const normalized = value.includes(',')
    ? value.replace(/\./g, '').replace(',', '.')
    : value;
  const capacity = Number(normalized);
  return Number.isFinite(capacity) && capacity > 0 ? capacity : null;
}

function extractClientName(lines: string[]): string | null {
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const inlineName = valueAfterLabel(lines[index], 'CLIENTE');
    if (inlineName) return inlineName;
    if (/^CLIENTE\s*:?$/i.test(lines[index])) {
      return nextNonEmptyLine(lines, index + 1);
    }
  }
  return null;
}

function extractInverterCandidates(text: string, lines: string[]): DiagramInverterCandidate[] {
  const inverterIndexes = lines.reduce<number[]>((indexes, line, index) => {
    if (/^INVERSOR$/i.test(line)) indexes.push(index);
    return indexes;
  }, []);

  const capacities = [
    ...text.matchAll(
      /(?:POT[ÊE]NCIA\s+(?:TOTAL|DC)|CAPACIDADE\s+DC)\s*:?\s*([\d.,]+)\s*KWP\b/gi
    )
  ]
    .map((match) => parseKilowatts(match[1]))
    .filter((capacity): capacity is number => capacity !== null);

  return inverterIndexes.map((start, inverterIndex) => {
    const section = lines.slice(start + 1, inverterIndexes[inverterIndex + 1] ?? start + 9);
    const explicitManufacturer = section
      .map((line) => valueAfterLabel(line, 'FABRICANTE'))
      .find((value): value is string => value !== null);
    const explicitModel = section
      .map((line) => valueAfterLabel(line, 'MODELO'))
      .find((value): value is string => value !== null);

    const values = section.filter(
      (line) =>
        !/^(?:DC|AC|=|~|POT(?:[ÊE]NCIA)?\s+MAX|POT[ÊE]NCIA\s+TOTAL|CARACTER[IÍ]STICAS|INVERSOR)\b/i.test(
          line
        )
    );
    const manufacturer = explicitManufacturer || values[0] || '';
    const model = explicitModel || values.find((value) => value !== manufacturer) || '';
    const capacity =
      capacities.length === inverterIndexes.length
        ? capacities[inverterIndex]
        : capacities.length === 1 && inverterIndexes.length === 1
          ? capacities[0]
          : null;

    return {
      manufacturer,
      model,
      dc_capacity_kwp: capacity
    };
  });
}

export function extractDiagramFields(text: string): DiagramImportPreview {
  if (!text.trim()) throw new DiagramTextNotFoundError();

  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  return {
    client_name: extractClientName(lines),
    inverters: extractInverterCandidates(text, lines)
  };
}

export async function previewDiagramPdf(data: Buffer): Promise<DiagramImportPreview> {
  const parser = new PDFParse({ data });
  try {
    const result = await parser.getText();
    return extractDiagramFields(result.text);
  } finally {
    await parser.destroy();
  }
}
