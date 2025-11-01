// Polyfill must run BEFORE any imports that may rely on global/Buffer
import { Buffer } from 'buffer'
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const g: any = globalThis as any;
if (!g.global) g.global = g;
if (!g.Buffer) g.Buffer = Buffer;

import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './index.css'
import { PrivyProvider } from '@privy-io/react-auth'

createRoot(document.getElementById("root")!).render(
  <PrivyProvider
    appId={import.meta.env.VITE_PRIVY_APP_ID as string}
    config={{
      loginMethods: ['email'],
      embeddedWallets: { createOnLogin: 'users-without-wallets' } as any,
    }}
  >
    <App />
  </PrivyProvider>
);
