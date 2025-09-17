// Frontend-only wallet connection logs stored in localStorage
// No backend calls. Provides helpers to append, read, clear, and export logs.

export type WalletLog = {
  timestamp: string; // ISO string
  addresses: string[];
  primary: string | null;
  // Optional metadata we can capture without backend
  userAgent?: string;
  locale?: string;
};

const STORAGE_KEY = 'wallet_connect_logs_v1';

export function getWalletLogs(): WalletLog[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function appendWalletLog(entry: WalletLog) {
  const prev = getWalletLogs();
  const next = [...prev, entry];
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore quota or JSON errors silently
  }
}

export function clearWalletLogs() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function downloadWalletLogs(filename = 'wallet-connect-logs.json') {
  const data = JSON.stringify(getWalletLogs(), null, 2);
  const blob = new Blob([data], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
