import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { usePrivy } from '@privy-io/react-auth';

function getAuth() {
  try {
    const raw = localStorage.getItem('auth_user_v1');
    if (!raw) return { email: null, wallet: null };
    const u = JSON.parse(raw);
    return {
      email: typeof u?.email === 'string' ? u.email : null,
      wallet: typeof u?.wallet_address === 'string' ? u.wallet_address : null,
    };
  } catch {
    return { email: null, wallet: null };
  }
}

const PaidGate: React.FC<React.PropsWithChildren> = ({ children }) => {
  const HIDE_PAYMENT = ((): boolean => {
    const v = String((import.meta as any)?.env?.VITE_HIDE_PAYMENT ?? '').trim().toLowerCase();
    return v === '1' || v === 'true';
  })();
  const nav = useNavigate();
  const loc = useLocation();
  const [loading, setLoading] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const { ready: privyReady, authenticated, user } = (usePrivy() as any);
  const privyEmail = authenticated ? (user?.email?.address || user?.email || null) : null;
  const auth = useMemo(() => getAuth(), [loc.key]);

  useEffect(() => {
    if (HIDE_PAYMENT) { setAllowed(true); setLoading(false); return; }
    let mounted = true;
    (async () => {
      // Wait for Privy to initialize so we can prefer its identity
      if (!privyReady) return;

      // CRITICAL: Require authentication - either Privy OR legacy localStorage
      const hasIdentity = authenticated || privyEmail || auth.email;
      if (!hasIdentity) {
        // No identity at all - block access and stay loading (AuthGate should show)
        if (mounted) setLoading(false);
        setAllowed(false);
        return;
      }

      try {
        const { data, error } = await supabase.functions.invoke('user-paid-status', {
          body: { user_email: privyEmail ?? auth.email, wallet_address: auth.wallet },
        });
        if (!mounted) return;
        if (error) throw error;
        const ok = Boolean((data as any)?.is_paid);
        setAllowed(ok);
      } catch {
        setAllowed(false);
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, [auth.email, auth.wallet, privyReady, privyEmail, authenticated]);

  useEffect(() => {
    if (loading) return;
    if (allowed) return;
    const isPayRoute = loc.pathname.startsWith('/pay');
    if (!isPayRoute) {
      const ret = encodeURIComponent(loc.pathname + loc.search);
      nav(`/pay?return=${ret}`, { replace: true });
    }
  }, [loading, allowed, loc.pathname, loc.search, nav]);

  if (HIDE_PAYMENT) return <>{children}</>;
  if (!allowed) return null;
  return <>{children}</>;
};

export default PaidGate;
