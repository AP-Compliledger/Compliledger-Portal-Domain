import React, { useEffect, useMemo, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { getWalletLogs, clearWalletLogs, downloadWalletLogs, WalletLog } from '@/lib/walletLog';
import { format } from 'date-fns';

// Simple password gate. You can override via Vite env: VITE_USERS_PAGE_PASSWORD
// Strong default pass (change in env for production):
const DEFAULT_PASS = 'u$ers-Adm1n-9f3b2c2a-5e7d-41c6-8a1a-9d0b7f4c6e2d';
const USERS_PASS = (import.meta as any).env?.VITE_USERS_PAGE_PASSWORD || DEFAULT_PASS;

function formatTs(iso: string) {
  try {
    return format(new Date(iso), 'yyyy-MM-dd HH:mm:ss XXX');
  } catch {
    return iso;
  }
}

const Users: React.FC = () => {
  const [authorized, setAuthorized] = useState(false);
  const [password, setPassword] = useState('');
  const [logs, setLogs] = useState<WalletLog[]>([]);

  useEffect(() => {
    if (authorized) setLogs(getWalletLogs());
  }, [authorized]);

  const total = logs.length;
  const last = useMemo(() => (total > 0 ? logs[total - 1] : null), [total, logs]);

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (password === USERS_PASS) {
      setAuthorized(true);
    } else {
      alert('Invalid password');
    }
  };

  const handleRefresh = () => setLogs(getWalletLogs());
  const handleClear = () => {
    if (confirm('Clear all wallet logs?')) {
      clearWalletLogs();
      setLogs([]);
    }
  };

  if (!authorized) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <Card className="w-full max-w-sm">
          <CardHeader>
            <CardTitle>Enter Password</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleUnlock} className="space-y-4">
              <Input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
              />
              <Button type="submit" className="w-full">Unlock</Button>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen p-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-semibold">Wallet Connections</h1>
        <div className="flex gap-2">
          <Button variant="outline" onClick={handleRefresh}>Refresh</Button>
          <Button variant="secondary" onClick={() => downloadWalletLogs()}>Export JSON</Button>
          <Button variant="destructive" onClick={handleClear}>Clear</Button>
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-4 mb-6">
        <Card>
          <CardHeader>
            <CardTitle>Total</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{total}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Last Primary</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="font-mono break-all">{last?.primary ?? '-'}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Last Timestamp</CardTitle>
          </CardHeader>
          <CardContent>
            <div>{last ? formatTs(last.timestamp) : '-'}</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Log Entries</CardTitle>
        </CardHeader>
        <CardContent>
          {logs.length === 0 ? (
            <div className="text-sm text-muted-foreground">No wallet connections recorded yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="text-left border-b">
                    <th className="py-2 pr-4">#</th>
                    <th className="py-2 pr-4">Timestamp</th>
                    <th className="py-2 pr-4">Primary</th>
                    <th className="py-2 pr-4">Addresses</th>
                    <th className="py-2 pr-4">Locale</th>
                    <th className="py-2 pr-4">User Agent</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((l, idx) => (
                    <tr key={idx} className="border-b align-top">
                      <td className="py-2 pr-4">{idx + 1}</td>
                      <td className="py-2 pr-4 whitespace-nowrap">{formatTs(l.timestamp)}</td>
                      <td className="py-2 pr-4 break-all font-mono">{l.primary ?? '-'}</td>
                      <td className="py-2 pr-4 break-all font-mono">{l.addresses.join(', ')}</td>
                      <td className="py-2 pr-4">{l.locale ?? '-'}</td>
                      <td className="py-2 pr-4 max-w-[420px] truncate" title={l.userAgent}>{l.userAgent ?? '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default Users;
