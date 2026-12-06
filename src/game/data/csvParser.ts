/**
 * 零依赖 RFC 4180 CSV 解析与序列化工具（纯 TypeScript，不依赖 React / Phaser）
 * - 支持 UTF-8 BOM（\uFEFF）自动剥离与导出写入（确保 Excel / WPS 打开中文不乱码）
 * - 支持单元格内逗号、换行与双引号转义（""）
 */

export type CsvRow = Record<string, string>;

export function parseCsvMatrix(raw: string): string[][] {
  const text = raw.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(field);
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') {
        i += 1;
      }
      currentRow.push(field);
      field = '';
      if (currentRow.some((cell) => cell.trim() !== '')) {
        rows.push(currentRow);
      }
      currentRow = [];
    } else if (ch === '\n') {
      currentRow.push(field);
      field = '';
      if (currentRow.some((cell) => cell.trim() !== '')) {
        rows.push(currentRow);
      }
      currentRow = [];
    } else {
      field += ch;
    }
  }

  currentRow.push(field);
  if (currentRow.some((cell) => cell.trim() !== '')) {
    rows.push(currentRow);
  }

  return rows;
}

export function parseCsvObjects(raw: string): CsvRow[] {
  const matrix = parseCsvMatrix(raw);
  if (matrix.length < 2) return [];
  const headers = matrix[0].map((h) => h.trim());
  const result: CsvRow[] = [];

  for (let r = 1; r < matrix.length; r += 1) {
    const line = matrix[r];
    // 跳过以 # 开头的注释行，方便策划在表格里加说明行
    if ((line[0] ?? '').trim().startsWith('#')) continue;
    const obj: CsvRow = {};
    for (let c = 0; c < headers.length; c += 1) {
      const key = headers[c];
      if (!key) continue;
      obj[key] = (line[c] ?? '').trim();
    }
    result.push(obj);
  }

  return result;
}

function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function serializeCsv(
  headers: readonly string[],
  rows: ReadonlyArray<Record<string, unknown>>,
  withUtf8Bom = true,
): string {
  const lines: string[] = [headers.map((h) => escapeCsvCell(h)).join(',')];
  for (const row of rows) {
    lines.push(headers.map((h) => escapeCsvCell(row[h])).join(','));
  }
  return `${withUtf8Bom ? '\uFEFF' : ''}${lines.join('\r\n')}\r\n`;
}
