import { HttpErrorResponse, HttpParams } from '@angular/common/http';

/** Boş/null değerleri atlayarak nesneden HttpParams üretir. */
export function toHttpParams(obj: object | null | undefined): HttpParams {
  let params = new HttpParams();
  if (!obj) return params;
  Object.entries(obj).forEach(([key, value]) => {
    if (value === null || value === undefined || value === '') return;
    params = params.set(key, String(value));
  });
  return params;
}

/** API hata yanıtından kullanıcıya gösterilecek mesajı çıkarır. */
export function getErrorMessage(err: unknown, fallback: string): string {
  if (!(err instanceof HttpErrorResponse)) return fallback;
  if (err.status === 0) return 'Sunucuya ulaşılamadı. Bağlantınızı kontrol edin.';
  const body = err.error;
  if (body && typeof body === 'object') {
    const errors: string[] = Array.isArray(body.errors) ? body.errors : [];
    const message: string = body.message || body.Message || '';
    if (message && errors.length) return `${message}\n• ${errors.join('\n• ')}`;
    if (message) return message;
  }
  if (typeof body === 'string' && body.trim() && body.length < 300) return body;
  return fallback;
}

/** Blob yanıtını tarayıcıda indirir. */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(url);
}

/** Sayfalama butonları için görünecek sayfa numaraları (… ile kısaltılmış). */
export function pageNumbers(current: number, total: number): (number | '…')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages: (number | '…')[] = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) pages.push('…');
  for (let i = start; i <= end; i++) pages.push(i);
  if (end < total - 1) pages.push('…');
  pages.push(total);
  return pages;
}
