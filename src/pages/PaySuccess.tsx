import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { supabase } from '@/lib/supabase';
import { toast } from 'sonner';

function getAuth() {
  try {
    const raw = localStorage.getItem('auth_user_v1');
    if (!raw) return { email: null, wallet: null } as const;
    const u = JSON.parse(raw);
    return {
      email: typeof u?.email === 'string' ? u.email : null,
      wallet: typeof u?.wallet_address === 'string' ? u.wallet_address : null,
    } as const;
  } catch {
    return { email: null, wallet: null } as const;
  }
}

const PaySuccess: React.FC = () => {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [verifying, setVerifying] = useState(true);
  const session_id = params.get('session_id') || '';
  const ret = params.get('return') || '/company';
  const auth = getAuth();

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        if (!session_id) {
          toast.error('Missing session id');
          nav('/pay', { replace: true });
          return;
        }
        const { data, error } = await supabase.functions.invoke('stripe-verify-session', {
          body: { session_id, user_email: auth.email, wallet_address: auth.wallet },
        });
        if (!mounted) return;
        if (error) throw error;
        if ((data as any)?.ok && (data as any)?.is_paid) {
          toast.success('Payment verified');
          nav(ret, { replace: true });
          return;
        }
        toast.error('Payment not verified yet. Please wait or contact support.');
      } catch (e: any) {
        try { console.error('[ui] checkout verify failed', e); } catch {}
        toast.error('We could not verify your payment yet. Please refresh or try again shortly.');
      } finally {
        if (mounted) setVerifying(false);
      }
    })();
    return () => { mounted = false; };
  }, [session_id, auth.email, auth.wallet, nav, ret]);

  return (
    <div className="max-w-xl mx-auto p-6">
      <Card className="cosmic-glass">
        <CardHeader>
          <CardTitle>Payment Success</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {verifying ? (
            <p className="text-sm text-muted-foreground">Verifying your payment…</p>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">If you are not redirected automatically, click below.</p>
              <Button onClick={() => nav(ret, { replace: true })}>Continue</Button>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default PaySuccess;
