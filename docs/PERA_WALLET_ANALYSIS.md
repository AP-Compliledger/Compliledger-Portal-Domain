# Pera Wallet Flow — In-Depth Analysis

## Executive Summary

Your codebase has **Pera Wallet connection** but **NO challenge-response JWT auth** or **NFT minting integration**. The documented 6-step flow from the feedback microservice is completely separate from your current implementation.

---

## Current State

### ✅ What You Have
- Pera Wallet connection (`usePeraWallet` hook)
- Email-based feedback submission
- Stripe payment flow
- Privy auth (recently added)

### ❌ What's Missing
- Challenge-response wallet auth (Steps 2-4)
- JWT issuance and storage
- NFT minting integration (Step 6)
- Opt-in/transfer flow
- `algosdk` dependency

---

## The 6-Step Flow

### Step 1: Connect Pera Wallet
**Status**: ✅ Implemented in `AuthGate.tsx`

### Step 2: Get Challenge (Nonce)
**Status**: ❌ Not implemented  
**Endpoint**: `POST /v1/auth/wallet_challenge`  
**What's needed**: Add API call in `src/lib/api.ts`

### Step 3: Sign 0-ALGO Transaction
**Status**: ❌ Not implemented  
**Requirements**:
- Install `algosdk`
- Create signing utility
- Build 0-ALGO self-payment with nonce in note

### Step 4: Verify Wallet (Get JWT)
**Status**: ❌ Not implemented  
**Endpoint**: `POST /v1/auth/wallet_verify`  
**What's needed**: API call + JWT storage

### Step 5: Create Feedback
**Status**: ⚠️ Partially implemented  
**Issue**: Uses email auth, not JWT

### Step 6: Mint NFT
**Status**: ❌ Not implemented  
**Endpoint**: `POST /v1/feedback/{id}/mint-nft/direct`  
**What's needed**: Full integration with opt-in flow

---

## Integration Points

### 1. AuthGate.tsx
Add new "Wallet Auth" tab with challenge-response flow.

### 2. CompanyPortal.tsx
Add "Mint NFT" button after feedback submission.

### 3. src/lib/api.ts
Add `walletAuthApi` and `nftApi` functions.

### 4. src/lib/walletAuth.ts (new)
Create signing utility using `algosdk`.

---

## Implementation Plan

### Phase 1: Wallet Auth (2 days)
1. Install `algosdk`
2. Create wallet auth utilities
3. Add to AuthGate
4. Test JWT flow

### Phase 2: NFT Minting (2 days)
1. Add NFT API functions
2. Integrate into feedback flow
3. Handle opt-in/transfer
4. Test end-to-end

### Phase 3: Polish (1 day)
1. Loading states
2. Error handling
3. Success animations

---

## Security Notes

- JWT in localStorage (XSS risk; consider httpOnly cookies)
- 0-ALGO self-payment prevents value transfer
- Nonce expires in 5 minutes
- Service wallet needs TestNet ALGO for fees

---

## Testing

```bash
# Challenge
curl -sX POST "$BASE/v1/auth/wallet_challenge" \
  -H "Content-Type: application/json" \
  -d '{"address":"YOUR_ADDRESS"}'

# Verify (after signing)
curl -sX POST "$BASE/v1/auth/wallet_verify" \
  -H "Content-Type: application/json" \
  -d '{"address":"...","nonce":"...","signed_txn_b64":"..."}'

# Mint NFT
curl -sX POST "$BASE/v1/feedback/$ID/mint-nft/direct" \
  -H "Authorization: Bearer $JWT"
```

---

## Next Steps

1. Review with team
2. Prioritize wallet auth implementation
3. Create tickets
4. Begin development

**Estimated Total Effort**: 3-5 days
