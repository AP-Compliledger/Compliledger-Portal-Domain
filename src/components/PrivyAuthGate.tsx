import { useEffect } from 'react';
import { usePrivy } from '@privy-io/react-auth';

/**
 * This component does NOT auto-trigger login.
 * It just ensures Privy is ready and user can click "Sign in" button in Header.
 * We removed auto-trigger to give users control over when they authenticate.
 */
export default function PrivyAuthGate() {
  const { ready, authenticated } = usePrivy() as any;

  useEffect(() => {
    // Just log the auth state for debugging
    if (ready) {
      console.log('[PrivyAuthGate] Ready. Authenticated:', authenticated);
    }
  }, [ready, authenticated]);

  // Don't render anything - Privy modal is controlled by Header's "Sign in" button
  return null;
}
