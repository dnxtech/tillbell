// Pinned from AnomaPay's live configuration on 2026-12-26. The till trusts these, not a remote config.
export const BSC = {
  chainId: 56,
  network: "bsc",
  protocolAdapter: "0x96f77c57a9fd3c3bd9fa249ded3d81335bfd053b",
  forwarder: "0x4902fdf89caa9f5957892367fe6ef2fa65daa607",
  usdt: "0x55d398326f99059ff775485246999027b3197955",
  usdtDecimals: 18,
  transferLogicRef: "bcab4a348e091a47923a602d09d79077ff8a31f227355c9acdf628b6900db9f3",
  resourcePayloadTopic: "0x3a134d01c07803003c63301717ddc4612e6c47ae408eeea3222cded532d02ae6",
  actionExecutedTopic: "0x4ce7c1102060be4f28b229199140fdd5112d4214fe9541bc9b23541e4592cc32",
  logRpcs: [
    { url: "https://bsc-rpc.publicnode.com", maxRange: 5000 },
    { url: "https://1rpc.io/bnb", maxRange: 50 },
  ],
  checkRpc: "https://bsc-dataseed.bnbchain.org",
  backend: "https://pay.v2.prod.heliax.app",
  indexer: "https://galileo.v2.prod.heliax.app",
  appSendUrl: "https://anomapay.app/send?address=",
  explorerTx: "https://bscscan.com/tx/",
} as const;
