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

      if (email) {
        // Sync to localStorage for legacy gates
        const authUser = {
          email,
          wallet_address: wallet || '',
          full_name: email.split('@')[0] || 'User',
          company: '',
          role: '',
          message: '',
          consent: false,
        };
        
        try {
          localStorage.setItem('auth_user_v1', JSON.stringify(authUser));
          window.dispatchEvent(new CustomEvent('auth:change'));
        } catch {}

        // Best-effort sync to Supabase contact_submissions without requiring a unique constraint
        (async () => {
          try {
            const updates = {
              email,
              wallet_address: wallet,
              full_name: authUser.full_name,
              updated_at: new Date().toISOString(),
            } as any;

            // Prefer updating by email if present
            const { data: byEmail } = await supabase
              .from('contact_submissions')
              .select('email')
              .eq('email', email)
              .maybeSingle();

            if (byEmail) {
              await supabase.from('contact_submissions').update(updates).eq('email', email);
              return;
            }

            // Otherwise, try updating by wallet address if available
            if (wallet) {
              const { data: byWallet } = await supabase
                .from('contact_submissions')
                .select('wallet_address')
                .eq('wallet_address', wallet)
                .maybeSingle();
              if (byWallet) {
                await supabase.from('contact_submissions').update(updates).eq('wallet_address', wallet);
                return;
              }
            }

            // Finally, insert if nothing exists
            await supabase.from('contact_submissions').insert(updates);
          } catch (e) {
            console.warn('Privy sync error (non-fatal):', e);
          }
        })();
      }
    }
  }, [ready, authenticated, user]);

  return null;
}
