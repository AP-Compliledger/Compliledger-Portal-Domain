import { useEffect } from 'react';
import { usePrivy } from '@privy-io/react-auth';
import { supabase } from '@/lib/supabase';

/**
 * Syncs Privy authentication to localStorage and Supabase
 * This ensures legacy auth gates work with Privy sessions
 */
export default function PrivySync() {
  const { ready, authenticated, user } = usePrivy() as any;

  useEffect(() => {
    if (!ready) return;

    if (authenticated && user) {
      const email = user?.email?.address || user?.email || null;
      const wallet = user?.wallet?.address || user?.embeddedWallet?.address || null;

      (async () => {
        try {
          // If a local session already exists, just keep it fresh and exit.
          const existing = localStorage.getItem('auth_user_v1');
          if (existing) {
            try { window.dispatchEvent(new CustomEvent('auth:change')); } catch {}
            return;
          }

          // Only mirror into local session if a profile already exists in Supabase
          let profile: any = null;
          if (email) {
            const { data } = await supabase
              .from('contact_submissions')
              .select('wallet_address, full_name, email, company, role, message, consent')
              .eq('email', email)
              .maybeSingle();
            profile = data || null;
          }
          if (!profile && wallet) {
            const { data } = await supabase
              .from('contact_submissions')
              .select('wallet_address, full_name, email, company, role, message, consent')
              .eq('wallet_address', wallet)
              .maybeSingle();
            profile = data || null;
          }

          if (profile) {
            try {
              localStorage.setItem('auth_user_v1', JSON.stringify(profile));
              window.dispatchEvent(new CustomEvent('auth:change'));
            } catch {}
          }
          // If no profile found, do nothing. AuthGate will remain open.
        } catch (e) {
          console.warn('Privy sync lookup error (non-fatal):', e);
        }
      })();
    }
  }, [ready, authenticated, user]);

  return null;
}
