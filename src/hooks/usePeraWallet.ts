import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  // Ensure a single stable instance across renders
  const peraRef = useRef<PeraWalletConnect | null>(null);
  if (!peraRef.current) {
    // Constructor currently does not accept dapp metadata options; keep default initialization
    peraRef.current = new PeraWalletConnect();
  }
  const pera = peraRef.current;
  const [accounts, setAccounts] = useState<string[]>([]);
  const account = accounts[0] || null;
  const isConnected = accounts.length > 0;

  // Attempt to reconnect to an existing session on mount
  useEffect(() => {
    let mounted = true;
    // Reconnect previous session and attach listeners
    (async () => {
      try {
        const existing = await pera.reconnectSession();
        if (!mounted) return;
        if (existing && existing.length > 0) {
          setAccounts(existing);
        }
      } catch {
        // ignore stale session errors
      }
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const connector: any = (pera as any).connector;
        connector?.off?.('disconnect');
        connector?.off?.('session_update');
        connector?.on?.('disconnect', () => setAccounts([]));
        connector?.on?.('session_update', (payload: any) => {
          const newAccounts: string[] | undefined = payload?.params?.[0]?.accounts;
          if (Array.isArray(newAccounts)) setAccounts(newAccounts);
        });
      } catch {
        // ignore
      }
    })();
    return () => { mounted = false; };
  }, [pera]);

  const connect = useCallback(async () => {
    try {
      // While the Pera modal is open, mark body so app overlays yield
      try { document.body.classList.add('pera-open'); } catch {}
      // Ensure any stale session is handled before attempting a fresh connect
      try { await pera.reconnectSession(); } catch {}
      const newAccounts = await pera.connect();
      if (Array.isArray(newAccounts) && newAccounts.length > 0) {
        setAccounts(newAccounts);
        try {
          appendWalletLog({
            timestamp: new Date().toISOString(),
            addresses: newAccounts,
            primary: newAccounts[0] || null,
            userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : undefined,
            locale: typeof navigator !== 'undefined' ? navigator.language : undefined,
          });
        } catch {}
      }
      // Re-attach listeners defensively
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const connector: any = (pera as any).connector;
      connector?.off?.('disconnect');
      connector?.on?.('disconnect', () => setAccounts([]));
    } catch (e: any) {
      const closedByUser = /CONNECT_MODAL_CLOSED|Modal closed|Modal closed by user/i.test(String(e?.data?.type || e?.message || e || ''));
      if (!closedByUser) {
        // eslint-disable-next-line no-console
        console.error('[pera] connect failed', e);
      }
    }
    finally {
      try { document.body.classList.remove('pera-open'); } catch {}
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
