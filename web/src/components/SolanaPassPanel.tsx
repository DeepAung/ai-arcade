"use client";

import React, { useEffect, useState } from "react";
import { ExternalLink, ShieldCheck, Sparkles } from "lucide-react";
import { CONTRACTS, explorerAddressUrl } from "@/lib/kub/config";
import { type PassInfo, readPass, requestPassAttestation } from "@/lib/kub/solanaPass";
import type { GroveChain } from "@/lib/kub/useGroveChain";
import { PASS_PRICE_LAMPORTS, SOLANA_CLUSTER, solscanTxUrl } from "@/lib/solana/pass";
import { listSolanaWallets, txSolanaPayForPass, watchSolanaWallets } from "@/lib/solana/solanaClient";

type Toast = (title: string, detail: string, tone?: "good" | "rare" | "warn" | "chain") => void;

const PENDING_SIG_KEY = "pixel-grove-pass-solana-sig";
const PASS_PRICE_SOL = PASS_PRICE_LAMPORTS / 1e9;

interface SolanaPassPanelProps {
  chain: GroveChain;
  solanaAddress: string;
  solanaBalance: string;
  onConnectSolana: (walletName: string) => void;
  onAddSolanaTx: (sig: string, label: string) => void;
  onSummonPassWeather: () => void;
  pushToast: Toast;
}

/** Pay SOL on Solana -> the server checks it and signs -> the pass is recorded for the KUB address on KUB. */
export function SolanaPassPanel({
  chain,
  solanaAddress,
  solanaBalance,
  onConnectSolana,
  onAddSolanaTx,
  onSummonPassWeather,
  pushToast,
}: SolanaPassPanelProps) {
  const [wallets, setWallets] = useState<string[]>([]);
  const [pass, setPass] = useState<PassInfo | null>(null);
  const [pendingSig, setPendingSig] = useState("");
  const [paying, setPaying] = useState(false);
  const kubAddress = chain.address;
  const busy = chain.busy || paying;

  useEffect(() => {
    setWallets(listSolanaWallets());
    setPendingSig(localStorage.getItem(PENDING_SIG_KEY) ?? "");
    return watchSolanaWallets(() => setWallets(listSolanaWallets()));
  }, []);

  useEffect(() => {
    if (!kubAddress) return setPass(null);
    readPass(kubAddress).then(setPass, () => setPass(null));
  }, [kubAddress]);

  const claimOnKub = async (signature: string) => {
    try {
      setPaying(true);
      const att = await requestPassAttestation(signature, kubAddress);
      await chain.claimPass(att);
      localStorage.removeItem(PENDING_SIG_KEY);
      setPendingSig("");
      setPass(await readPass(kubAddress));
      pushToast("Greenhouse Pass active!", "Paid on Solana, recorded on KUB.", "rare");
    } catch (e) {
      pushToast("KUB claim failed", e instanceof Error ? e.message : String(e), "warn");
    } finally {
      setPaying(false);
    }
  };

  const payAndClaim = async () => {
    let signature: string;
    try {
      setPaying(true);
      ({ signature } = await txSolanaPayForPass(kubAddress));
      localStorage.setItem(PENDING_SIG_KEY, signature);
      setPendingSig(signature);
      onAddSolanaTx(signature, "Greenhouse Pass payment");
    } catch (e) {
      setPaying(false);
      return pushToast("Solana payment failed", e instanceof Error ? e.message : String(e), "warn");
    }
    await claimOnKub(signature);
  };

  return (
    <div className="panel space-y-2.5 p-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="panel-title flex items-center gap-1.5">
          <Sparkles className="h-4 w-4 text-violet-600" aria-hidden /> Solana greenhouse pass
        </h3>
        {solanaAddress && (
          <span className="chip px-1.5 py-0.5 font-mono text-[10px]">
            {solanaAddress.slice(0, 4)}…{solanaAddress.slice(-4)} · {solanaBalance} SOL
          </span>
        )}
      </div>
      <p className="text-[11px] text-ink-soft">
        Pay {PASS_PRICE_SOL} SOL on Solana {SOLANA_CLUSTER}. The grove checks the payment and records your pass on KUB:
        summon <b className="text-ink">Rainbow</b> weather whenever you like.
        {CONTRACTS.solanaPass && (
          <>
            {" "}
            <a href={explorerAddressUrl(CONTRACTS.solanaPass)} target="_blank" rel="noreferrer" className="font-semibold text-forest underline">
              Contract
            </a>
          </>
        )}
      </p>

      {!CONTRACTS.solanaPass ? (
        <p className="text-xs text-ink-soft">
          No pass contract on this network yet (deploy SolanaGreenhousePass or set NEXT_PUBLIC_SOLANA_PASS_ADDRESS).
        </p>
      ) : pass ? (
        <>
          <div className="tile flex items-center justify-between gap-2 p-2 text-[11px]">
            <span className="flex items-center gap-1 font-bold text-forest">
              <ShieldCheck className="h-4 w-4" aria-hidden /> Pass active on KUB
            </span>
            <a href={solscanTxUrl(pass.solanaTx)} target="_blank" rel="noreferrer" className="flex items-center gap-1 font-semibold text-violet-700 underline">
              Solana payment <ExternalLink className="h-3 w-3" aria-hidden />
            </a>
          </div>
          <button type="button" onClick={onSummonPassWeather} disabled={busy} className="btn btn-sky w-full">
            Summon Rainbow weather
          </button>
        </>
      ) : !chain.connected ? (
        <p className="text-xs text-ink-soft">Connect a KUB wallet first: the pass is recorded for that address.</p>
      ) : !solanaAddress ? (
        wallets.length === 0 ? (
          <p className="text-xs text-ink-soft">No Solana wallet found. Install MetaMask (one wallet for KUB and Solana), Phantom or Solflare.</p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {wallets.map((name) => (
              <button key={name} type="button" onClick={() => onConnectSolana(name)} disabled={busy} className="btn btn-sm btn-soft">
                Connect {name}
              </button>
            ))}
          </div>
        )
      ) : pendingSig ? (
        <button type="button" onClick={() => void claimOnKub(pendingSig)} disabled={busy} className="btn btn-forest w-full">
          <ShieldCheck className="h-4 w-4" aria-hidden />
          Claim pass on KUB (payment already sent)
        </button>
      ) : (
        <button type="button" onClick={() => void payAndClaim()} disabled={busy} className="btn btn-sky w-full">
          Pay {PASS_PRICE_SOL} SOL → get the pass
        </button>
      )}
    </div>
  );
}
