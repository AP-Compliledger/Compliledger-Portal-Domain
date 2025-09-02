import { useCallback, useEffect, useMemo, useState } from 'react';
import { PeraWalletConnect } from '@perawallet/connect';
import { appendWalletLog } from '@/lib/walletLog';

// Simple address shortener for UI
function shortAddr(addr?: string | null) {
  if (!addr) return '';
  return addr.length > 10 ? `${addr.slice(0, 6)}…${addr.slice(-4)}` : addr;
}

export type UsePeraWallet = {
  pera: PeraWalletConnect;
  accounts: string[];
  account: string | null;
  isConnected: boolean;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
  shortAddress: string;
};

/**
 * Pera Wallet hook for connecting/disconnecting and session persistence.
 * Keeps minimal surface; transaction signing can be added where needed.
 */
export function usePeraWallet(): UsePeraWallet {
  const [pera] = useState(() => new PeraWalletConnect());
  const [accounts, setAccounts] = useState<string[]>([]);
  const account = accounts[0] || null;
  const isConnected = accounts.length > 0;

  // Attempt to reconnect to an existing session on mount
  useEffect(() => {
    let mounted = true;
    const attachDisconnect = () => {
      try {
        // Attach disconnect handler on underlying WalletConnect connector if present
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const connector: any = (pera as any).connector;
        connector?.on?.('disconnect', () => setAccounts([]));
      } catch {
        // ignore
      }
    };
    (async () => {
      try {
        const existing = await pera.reconnectSession();
        if (!mounted) return;
        if (existing && existing.length > 0) {
          setAccounts(existing);
          attachDisconnect();
        }
      } catch {
        // ignore
      }
    })();
    return () => {
      mounted = false;
      // no-op cleanup; listeners live on connector and are short-lived
    };
  }, [pera]);

  const connect = useCallback(async () => {
    try {
      const newAccounts = await pera.connect();
      setAccounts(newAccounts);
      // Frontend-only logging of connection event
      try {
        appendWalletLog({
          timestamp: new Date().toISOString(),
          addresses: newAccounts,
          primary: newAccounts[0] || null,
          userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : undefined,
          locale: typeof navigator !== 'undefined' ? navigator.language : undefined,
        });
      } catch {
        // ignore logging failures
      }
      // Attach disconnect listener after successful connect
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const connector: any = (pera as any).connector;
      connector?.on?.('disconnect', () => setAccounts([]));
    } catch (e: any) {
      // If the user closes the modal, ignore
      const msg = String(e?.message || e || '');
      if (!/Modal closed|Modal closed by user/i.test(msg)) {
        // eslint-disable-next-line no-console
        console.error('[pera] connect failed', e);
      }
    }
  }, [pera]);

  const disconnect = useCallback(async () => {
    try {
      await pera.disconnect();
    } finally {
      setAccounts([]);
    }
  }, [pera]);

  const shortAddress = useMemo(() => shortAddr(account), [account]);

  return { pera, accounts, account, isConnected, connect, disconnect, shortAddress };
}
