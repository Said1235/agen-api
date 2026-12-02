import { describe, expect, it } from "vitest";
import { studionet } from "genlayer-js/chains";
import { NETWORK, NETWORK_CHAIN_ID_HEX } from "@/lib/config";

describe("network configuration", () => {
  it("matches the SDK's studionet chain id and RPC", () => {
    expect(studionet.id).toBe(NETWORK.chainId);
    expect(studionet.rpcUrls.default.http[0]).toBe(NETWORK.rpcUrl);
  });
  it("uses the expected chain id and hex", () => {
    expect(NETWORK.chainId).toBe(61999);
    expect(NETWORK_CHAIN_ID_HEX).toBe("0xf22f");
  });
  it("documents that the SDK explorer differs from the owner-supplied one", () => {
    expect(studionet.blockExplorers?.default.url).not.toBe(NETWORK.explorerUrl);
    expect(NETWORK.explorerUrl).toBe("https://explorer-studio.genlayer.com");
  });
});

import { CONTRACT_ADDRESS, CONTRACT_ADDRESS_SOURCE, DEFAULT_CONTRACT_ADDRESS, isContractConfigured, isValidContractAddress, resolveContractAddress } from "@/lib/config";

describe("contract address resolution (the app must work with no .env file)", () => {
  it("the built-in default is a valid EIP-55 address", () => {
    expect(DEFAULT_CONTRACT_ADDRESS).toBe("0x7CD84d7c5075f55F76C15f80C9d0306C5a4F4225");
    expect(isValidContractAddress(DEFAULT_CONTRACT_ADDRESS)).toBe(true);
  });
  it("uses the default when the variable is missing, empty or blank", () => {
    for (const v of [undefined, "", "   "]) expect(resolveContractAddress(v)).toEqual({ address: DEFAULT_CONTRACT_ADDRESS, source: "default" });
  });
  it("uses a valid override", () => {
    const other = "0x" + "a".repeat(40);
    expect(resolveContractAddress(other)).toEqual({ address: other, source: "environment" });
  });
  it("never silently falls back when the override is invalid", () => {
    for (const bad of ["0x123", "not-an-address", "0x7cd84D7c5075f55F76C15f80C9d0306C5a4F4225"]) {
      expect(resolveContractAddress(bad)).toEqual({ address: "", source: "invalid-environment" });
    }
  });
  it("with no environment variable (as in a fresh clone) the app is configured", () => {
    expect(process.env.NEXT_PUBLIC_AGENTCALL_CONTRACT_ADDRESS).toBeUndefined();
    expect(CONTRACT_ADDRESS).toBe(DEFAULT_CONTRACT_ADDRESS);
    expect(CONTRACT_ADDRESS_SOURCE).toBe("default");
    expect(isContractConfigured()).toBe(true);
  });
});
