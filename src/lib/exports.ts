import * as Print from 'expo-print';
import { Platform } from 'react-native';
import * as XLSX from 'xlsx';

type Cell = string | number | null;
export interface Sheet { name: string; rows: Cell[][] }

/** Cross-platform .xlsx export: web = download, native = share sheet. */
export async function exportXlsx(filename: string, sheets: Sheet[]): Promise<void> {
  const wb = XLSX.utils.book_new();
  for (const sheet of sheets) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sheet.rows), sheet.name.slice(0, 31));
  }

  if (Platform.OS === 'web') {
    XLSX.writeFile(wb, filename);
    return;
  }

  const base64 = XLSX.write(wb, { type: 'base64', bookType: 'xlsx' }) as string;
  const { File, Paths } = await import('expo-file-system');
  const Sharing = await import('expo-sharing');
  const file = new File(Paths.cache, filename);
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  file.write(bytes);
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    dialogTitle: filename,
  });
}

/** Cross-platform PDF export: native = share sheet; web = print dialog (save as PDF). */
export async function exportPdf(filename: string, html: string): Promise<void> {
  if (Platform.OS === 'web') {
    const win = window.open('', '_blank');
    if (!win) throw new Error('請允許彈出視窗以匯出 PDF');
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 300); // let fonts/styles settle
    return;
  }
  const { uri } = await Print.printToFileAsync({ html });
  const Sharing = await import('expo-sharing');
  await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: filename });
}

/** Shared report shell — brand header + print-friendly table styling. */
export function reportHtml(title: string, subtitle: string, body: string): string {
  return `<!DOCTYPE html><html><head><meta charset="utf-8">
<style>
  body { font-family: 'Noto Sans TC', 'PingFang TC', 'Microsoft JhengHei', sans-serif;
         color: #1a202c; margin: 32px; }
  h1 { font-size: 20px; margin: 0 0 2px; }
  .sub { color: #5b6472; font-size: 13px; margin-bottom: 20px; }
  .brand { color: #2c5c88; font-weight: 700; font-size: 13px; letter-spacing: 2px; }
  table { border-collapse: collapse; width: 100%; font-size: 12px; }
  th, td { border: 1px solid #d7dde6; padding: 5px 8px; text-align: left; }
  th { background: #eef2f7; font-weight: 700; }
  tr:nth-child(even) td { background: #f8fafc; }
  .ok { color: #2f855a; font-weight: 700; }
  .no { color: #c0392b; font-weight: 700; }
  .lv { color: #b7791f; font-weight: 700; }
  .num { text-align: right; }
  @media print { body { margin: 12mm; } }
</style></head><body>
<div class="brand">弟子規家親共修班</div>
<h1>${title}</h1>
<div class="sub">${subtitle}</div>
${body}
</body></html>`;
}

/** Paginated fetch-all helper (Supabase caps a single select at 1000 rows). */
export async function fetchAll<T>(
  query: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const out: T[] = [];
  const page = 1000;
  for (let from = 0; ; from += page) {
    const { data, error } = await query(from, from + page - 1);
    if (error) throw error;
    if (!data?.length) break;
    out.push(...data);
    if (data.length < page) break;
  }
  return out;
}
