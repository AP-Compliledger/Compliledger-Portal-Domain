import algosdk from 'algosdk';
import { PeraWalletConnect } from '@perawallet/connect';

export async function signChallengeTransaction(
  pera: PeraWalletConnect,
  address: string,
  message?: string,
  nonce?: string,
): Promise<string> {
  const algod = new algosdk.Algodv2('', 'https://testnet-api.algonode.cloud', '');
  const sp = await algod.getTransactionParams().do();
  const noteText = message && String(message).trim().length > 0
    ? String(message)
    : `CompliLedger Authentication\n\nSign this message to prove you own this wallet.\n\nNonce: ${nonce ?? ''}`;
  const note = new TextEncoder().encode(noteText);
  const txn = algosdk.makePaymentTxnWithSuggestedParamsFromObject({
    from: address,
    to: address,
    amount: 0,
    note,
    suggestedParams: sp as any,
  } as any);
  const res: any[] = await (pera as any).signTransaction([{ txn: algosdk.encodeUnsignedTransaction(txn) }]);
  const item = res?.[0];
  const stx: Uint8Array | undefined =
    (item && (item.signedTransaction || item.blob)) ||
    (item instanceof Uint8Array ? item : undefined);
  if (!stx) throw new Error('Could not sign transaction');
  // Browser-safe base64 encode
  let b64: string;
  try {
    b64 = btoa(String.fromCharCode(...Array.from(stx)));
  } catch {
    // Minimal fallback: chunk to avoid call stack limits in older browsers
    let s = '';
    const CHUNK = 0x8000;
    for (let i = 0; i < stx.length; i += CHUNK) {
      s += String.fromCharCode(...stx.subarray(i, i + CHUNK));
    }
    b64 = btoa(s);
  }
  try { console.debug('[nft] signed_txn_b64 length', b64.length); } catch {}
  return b64;
}
