import { JsonRpcProvider, parseUnits } from "ethers";
import { KUB_NET, POLL_MS } from "./config";

// Single shared read provider with 12 s polling (public KUB RPCs ban IPs that poll faster: 403 "error code: 1006").
// batchMaxCount groups the calls ethers sends in the same tick into one HTTP request.
let _readProvider: JsonRpcProvider | null = null;
export function getReadProvider(): JsonRpcProvider {
  if (!_readProvider) {
    _readProvider = new JsonRpcProvider(KUB_NET.rpc, KUB_NET.id, { staticNetwork: true, batchMaxCount: 20 });
    _readProvider.pollingInterval = POLL_MS;
  }
  return _readProvider;
}

/** Legacy (type 0) tx options with gasPrice read from the chain (KUB Mainnet has no EIP-1559; never hard-code it). */
export async function legacyGasOpts(): Promise<{ type: 0; gasPrice: bigint }> {
  const { gasPrice } = await getReadProvider().getFeeData();
  return { type: 0, gasPrice: gasPrice ?? parseUnits("30", "gwei") };
}
