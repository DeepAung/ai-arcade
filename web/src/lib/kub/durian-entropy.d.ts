import type { Provider, Signer } from "ethers";

export declare class DurianEntropy {
  constructor(opts: {
    address: string;
    workerUrl: string;
    provider: Provider;
  });
  fee(cbGas: number): Promise<bigint>;
  feeAndGas(cbGas: number): Promise<{ value: bigint }>;
  idFromReceipt(receipt: unknown): bigint;
  settle(
    id: bigint,
    opts: {
      signer: Signer;
      onState?: (state: string) => void;
      timeoutMs?: number;
      pollMs?: number;
    }
  ): Promise<bigint>;
}
