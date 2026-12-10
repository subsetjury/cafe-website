// Xuất mảng dòng thành file CSV (UTF-8 BOM để Excel hiển thị đúng dấu tiếng Việt)
export function taiCsv(tenFile, tieuDe, dong) {
  const esc = (v) => {
    const s = String(v ?? '');
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [tieuDe.map(esc).join(','), ...dong.map((r) => r.map(esc).join(','))];
  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = tenFile.endsWith('.csv') ? tenFile : `${tenFile}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
