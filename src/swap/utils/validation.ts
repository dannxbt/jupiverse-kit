import { PublicKey } from "@solana/web3.js";
import { QuoteResponse, Token } from "./interfaces";
import { safeHttpUrl } from "../../utils/safeHttpUrl";

export const WSOL_MINT = "So11111111111111111111111111111111111111112";
export const MAX_TOKEN_DECIMALS = 18;
export const MIN_SLIPPAGE_PERCENT = 0.01;
export const MAX_SLIPPAGE_PERCENT = 100;

const INTEGER_STRING = /^(0|[1-9]\d*)$/;
const DECIMAL_STRING = /^(0|[1-9]\d*)(\.\d+)?$/;
const TX_SIGNATURE = /^[1-9A-HJ-NP-Za-km-z]{64,88}$/;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

export function isValidMint(value: unknown): value is string {
  if (typeof value !== "string" || value.length < 32 || value.length > 44) {
    return false;
  }
  try {
    return new PublicKey(value).toBase58() === value;
  } catch {
    return false;
  }
}

export function parseMint(value: unknown, label = "mint"): PublicKey {
  if (!isValidMint(value)) {
    throw new Error(`Invalid ${label}`);
  }
  return new PublicKey(value);
}

export function isValidDecimals(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= MAX_TOKEN_DECIMALS
  );
}

export function isIntegerString(value: unknown): value is string {
  return typeof value === "string" && INTEGER_STRING.test(value);
}

export function isTxSignature(value: unknown): value is string {
  return typeof value === "string" && TX_SIGNATURE.test(value);
}

export function isBase64(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length % 4 === 0 &&
    BASE64.test(value)
  );
}

export function clampSlippage(value: unknown): number {
  const slippage = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(slippage)) {
    return 3;
  }
  return Math.min(MAX_SLIPPAGE_PERCENT, Math.max(MIN_SLIPPAGE_PERCENT, slippage));
}

export function sanitizeAmountInput(value: unknown): string {
  if (typeof value !== "string") {
    return "";
  }
  const trimmed = value.trim();
  if (!trimmed || !DECIMAL_STRING.test(trimmed)) {
    return "";
  }
  return trimmed;
}

function normalizeAmountInput(amount: string | number): string {
  if (typeof amount === "number") {
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error("Invalid amount");
    }
    const asString = amount.toString();
    if (/[eE]/.test(asString)) {
      throw new Error("Amount must be a decimal string");
    }
    return asString;
  }

  const trimmed = amount.trim();
  if (!DECIMAL_STRING.test(trimmed)) {
    throw new Error("Invalid amount");
  }
  return trimmed;
}

export function toBaseUnits(amount: string | number, decimals: number): string {
  if (!isValidDecimals(decimals)) {
    throw new Error("Invalid token decimals");
  }

  const normalized = normalizeAmountInput(amount);
  const [whole, fraction = ""] = normalized.split(".");
  if (fraction.length > decimals) {
    throw new Error("Amount has too many decimal places");
  }

  const paddedFraction = fraction.padEnd(decimals, "0");
  const base = `${whole}${paddedFraction}`.replace(/^0+(?=\d)/, "");
  if (base === "0") {
    throw new Error("Amount must be greater than zero");
  }
  return base;
}

export function fromBaseUnits(amount: string, decimals: number): string {
  if (!isIntegerString(amount) || !isValidDecimals(decimals)) {
    throw new Error("Invalid token amount");
  }

  if (decimals === 0) {
    return amount;
  }

  const padded = amount.padStart(decimals + 1, "0");
  const whole = padded.slice(0, -decimals).replace(/^0+(?=\d)/, "");
  const fraction = padded.slice(-decimals).replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole;
}

export function sanitizeToken(token: Token | null | undefined): Token | null {
  if (!token || !isValidMint(token.address) || !isValidDecimals(token.decimals)) {
    return null;
  }
  if (typeof token.name !== "string" || typeof token.symbol !== "string") {
    return null;
  }

  return {
    address: token.address,
    name: token.name.slice(0, 64),
    symbol: token.symbol.slice(0, 16),
    decimals: token.decimals,
    logoURI: safeHttpUrl(token.logoURI) ?? "",
    tags: Array.isArray(token.tags)
      ? token.tags.filter((tag): tag is string => typeof tag === "string").slice(0, 32)
      : [],
    daily_volume: typeof token.daily_volume === "number" ? token.daily_volume : 0,
    freeze_authority:
      token.freeze_authority && isValidMint(token.freeze_authority)
        ? token.freeze_authority
        : null,
    mint_authority:
      token.mint_authority && isValidMint(token.mint_authority)
        ? token.mint_authority
        : null,
  };
}

const API_KEY = /^[\x21-\x7E]{1,256}$/;

export function jupiterHeaders(apiKey?: string): Record<string, string> {
  const headers: Record<string, string> = {};
  if (!apiKey) {
    return headers;
  }
  if (!API_KEY.test(apiKey)) {
    throw new Error("Invalid Jupiter API key");
  }
  headers["x-api-key"] = apiKey;
  return headers;
}

export function validateQuoteResponse(
  quote: QuoteResponse,
  expected: {
    inputMint: string;
    outputMint: string;
    amount: string;
    slippageBps: number;
    platformFeeBps?: number;
  }
): QuoteResponse {
  const expectedFeeBps = expected.platformFeeBps ?? 0;
  const actualFeeBps =
    quote?.platformFee && typeof quote.platformFee.feeBps === "number"
      ? quote.platformFee.feeBps
      : 0;

  if (
    !quote ||
    quote.inputMint !== expected.inputMint ||
    quote.outputMint !== expected.outputMint ||
    (quote.inAmount ?? quote.amount) !== expected.amount ||
    !isIntegerString(quote.inAmount ?? quote.amount) ||
    !isIntegerString(quote.outAmount) ||
    !isIntegerString(quote.otherAmountThreshold) ||
    quote.swapMode !== "ExactIn" ||
    !Number.isInteger(quote.slippageBps) ||
    quote.slippageBps < 0 ||
    quote.slippageBps > 10000 ||
    quote.slippageBps !== expected.slippageBps ||
    !Number.isInteger(expectedFeeBps) ||
    expectedFeeBps < 0 ||
    expectedFeeBps > 10000 ||
    actualFeeBps !== expectedFeeBps
  ) {
    throw new Error("Quote response did not match the requested swap");
  }

  parseMint(quote.inputMint, "input mint");
  parseMint(quote.outputMint, "output mint");
  return quote;
}

export function slippagePercentToBps(slippagePercent: number): number {
  const bps = Math.round(clampSlippage(slippagePercent) * 100);
  if (!Number.isInteger(bps) || bps < 1 || bps > 10000) {
    throw new Error("Invalid slippage");
  }
  return bps;
}
