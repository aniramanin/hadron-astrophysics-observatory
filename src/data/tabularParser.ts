import { SavedExperiment, SimulationOutput, UnitSystem } from '../types.ts';
import { formatScientific } from '../engine/constants.ts';

export interface ParsedTable {
  columns: string[];
  rows: Array<Record<string, string | number>>;
  numericStats: Record<string, { count: number; min: number; max: number; mean: number; stdDev: number }>;
}

/**
 * Parse CSV or JSON astronomical catalog files into typed tabular structures + column statistics.
 */
export function parseTabularText(text: string, fileName: string): ParsedTable {
  const trimmed = text.trim();
  if (!trimmed) throw new Error('Uploaded tabular file is empty.');

  let rows: Array<Record<string, string | number>> = [];
  let columns: string[] = [];

  if (fileName.toLowerCase().endsWith('.json') || trimmed.startsWith('[') || trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed) as unknown;
    const arr = Array.isArray(parsed)
      ? parsed
      : typeof parsed === 'object' && parsed !== null && Array.isArray((parsed as Record<string, unknown>).data)
        ? ((parsed as Record<string, unknown>).data as unknown[])
        : [parsed];
    rows = arr
      .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
      .slice(0, 500)
      .map((obj) => {
        const clean: Record<string, string | number> = {};
        for (const [k, v] of Object.entries(obj)) {
          clean[k] = typeof v === 'number' || typeof v === 'string' ? v : JSON.stringify(v);
        }
        return clean;
      });
    const colSet = new Set<string>();
    for (const r of rows) {
      for (const k of Object.keys(r)) colSet.add(k);
    }
    columns = Array.from(colSet);
  } else {
    const lines = trimmed.split(/\r?\n/).filter((l) => l.trim() && !l.trim().startsWith('#'));
    if (lines.length < 2) {
      throw new Error('CSV file must contain a header row and at least one data row.');
    }
    columns = splitCsvLine(lines[0]);
    for (let i = 1; i < Math.min(lines.length, 501); i++) {
      const cells = splitCsvLine(lines[i]);
      const row: Record<string, string | number> = {};
      columns.forEach((col, idx) => {
        const raw = (cells[idx] ?? '').trim();
        const num = raw !== '' ? Number(raw) : NaN;
        row[col] = Number.isFinite(num) ? num : raw;
      });
      rows.push(row);
    }
  }

  const numericStats: ParsedTable['numericStats'] = {};
  for (const col of columns) {
    const vals: number[] = [];
    for (const r of rows) {
      const v = r[col];
      if (typeof v === 'number' && Number.isFinite(v)) vals.push(v);
    }
    if (vals.length >= 2) {
      let sum = 0;
      let min = Infinity;
      let max = -Infinity;
      for (const v of vals) {
        sum += v;
        if (v < min) min = v;
        if (v > max) max = v;
      }
      const mean = sum / vals.length;
      let sq = 0;
      for (const v of vals) sq += (v - mean) ** 2;
      numericStats[col] = {
        count: vals.length,
        min,
        max,
        mean,
        stdDev: Math.sqrt(sq / (vals.length - 1)),
      };
    }
  }

  return { columns, rows, numericStats };
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

export function exportSimulationJson(
  output: SimulationOutput,
  params: Record<string, number>,
  unitSystem: UnitSystem
): string {
  return JSON.stringify(
    {
      platform: 'Hadron Astrophysics Simulation Lab',
      exportedAt: new Date().toISOString(),
      unitSystem,
      moduleId: output.moduleId,
      title: output.title,
      parameters: params,
      numericalMethod: output.numericalMethod,
      estimatedError: output.estimatedError,
      dimensionalCheck: output.dimensionalCheck,
      quantities: output.quantities,
      equations: output.equations,
      assumptions: output.assumptions,
      limitations: output.limitations,
      references: output.references,
    },
    null,
    2
  );
}

export function exportSimulationCsv(output: SimulationOutput): string {
  const header = 'id,label,symbol,si_value,si_unit,astro_value,astro_unit,uncertainty,classification';
  const lines = output.quantities.map((q) =>
    [
      q.id,
      `"${q.label.replace(/"/g, '""')}"`,
      `"${q.symbol.replace(/"/g, '""')}"`,
      q.siValue,
      `"${q.siUnit}"`,
      q.astroValue ?? '',
      `"${q.astroUnit ?? ''}"`,
      q.uncertainty ?? '',
      q.classification,
    ].join(',')
  );
  return [header, ...lines].join('\n');
}

export function exportSimulationMarkdownReport(
  output: SimulationOutput,
  params: Record<string, number>,
  experiments: SavedExperiment[]
): string {
  const paramLines = Object.entries(params)
    .map(([k, v]) => `- \`${k}\` = ${formatScientific(v, 5)}`)
    .join('\n');
  const quantRows = output.quantities
    .map(
      (q) =>
        `| ${q.label} (${q.symbol}) | ${formatScientific(q.siValue, 5)} ${q.siUnit} | ${
          q.astroValue !== undefined ? `${formatScientific(q.astroValue, 5)} ${q.astroUnit}` : '—'
        } | ${q.uncertainty !== undefined ? `±${formatScientific(q.uncertainty, 2)}` : '—'} | ${q.classification} |`
    )
    .join('\n');
  const eqLines = output.equations
    .map((e) => `1. **${e.title}**: \`${e.formula}\` — *${e.reference}*`)
    .join('\n');

  const expSection =
    experiments.length > 0
      ? `\n## Saved Workspace Runs (${experiments.length})\n` +
        experiments
          .slice(0, 10)
          .map((ex) => `- **${ex.name}** (${ex.timestamp}) [${ex.integrationMethod}]: ${ex.methodology}`)
          .join('\n')
      : '';

  return `# Hadron Astrophysics Simulation Report
## ${output.title}
Generated: ${new Date().toISOString()}

### Input Parameters
${paramLines}

### Computed Physical Quantities
| Quantity | SI Value | Astronomical Value | Uncertainty | Classification |
| --- | --- | --- | --- | --- |
${quantRows}

### Numerical Method & Verification
- **Method**: ${output.numericalMethod}
- **Error Estimate**: ${output.estimatedError}
- **Dimensional Consistency**: ${output.dimensionalCheck}

### Governing Equations
${eqLines}

### Physical Assumptions
${output.assumptions.map((a) => `- ${a}`).join('\n')}

### Model Limitations
${output.limitations.map((l) => `- ${l}`).join('\n')}

### Literature References
${output.references.map((r) => `- ${r}`).join('\n')}
${expSection}
`;
}

export function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
