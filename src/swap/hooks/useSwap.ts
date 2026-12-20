import { useCallback, useMemo, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import {
  Connection,
  LAMPORTS_PER_SOL,
  PublicKey,
} from "@solana/web3.js";
import { Token, QuoteResponse, SwapResponse } from "../utils/interfaces";
import { assertSafeRpcUrl } from "../../utils/safeHttpUrl";
import {
  fromBaseUnits,
  isTxSignature,
  isValidDecimals,
  jupiterHeaders,
  parseMint,
  slippagePercentToBps,
  toBaseUnits,
  validateQuoteResponse,
  WSOL_MINT,
} from "../utils/validation";
import {
  assertSafeSwapTransaction,
  assertSignedSwapTransaction,
  deserializeSwapTransaction,
} from "../utils/transaction";

// Minimum SOL to keep for gas fees (0.01 SOL)
const MIN_SOL_FOR_GAS = 0.01 * LAMPORTS_PER_SOL;
const REFERRAL_PROGRAM_ID = "REFER4ZgmyYx9c6He5XfaTMiGfdLwRnkV4RPp9t9iF3";

interface UseSwapProps {
  rpcUrl: string;
  referralKey?: string;
  platformFeeBps?: number;
  apiKey?: string;
}

export const useSwap = ({
  rpcUrl,
  referralKey,
  platformFeeBps,
  apiKey,
}: UseSwapProps) => {
  const { publicKey, signTransaction } = useWallet();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const connection = useMemo(
    () => new Connection(assertSafeRpcUrl(rpcUrl)),
    [rpcUrl]
  );

  const getQuote = useCallback(
    async (
      inputToken: Token,
      outputToken: Token,
      amount: number | string,
      slippageBps: number = 300
    ) => {
      try {
        setLoading(true);
        setError(null);

        const inputMint = parseMint(inputToken.address, "input mint").toBase58();
        const outputMint = parseMint(
          outputToken.address,
          "output mint"
        ).toBase58();
        if (!isValidDecimals(inputToken.decimals)) {
          throw new Error("Invalid input token decimals");
        }
        if (
          !Number.isInteger(slippageBps) ||
          slippageBps < 0 ||
          slippageBps > 10000
        ) {
          throw new Error("Invalid slippage");
        }

        const amountInBaseUnits = toBaseUnits(amount, inputToken.decimals);
        const url = new URL("https://api.jup.ag/swap/v1/quote");
        url.searchParams.append("inputMint", inputMint);
        url.searchParams.append("outputMint", outputMint);
        url.searchParams.append("amount", amountInBaseUnits);
        url.searchParams.append("slippageBps", slippageBps.toString());
        url.searchParams.append("restrictIntermediateTokens", "true");

        if (platformFeeBps) {
          if (
            !Number.isInteger(platformFeeBps) ||
            platformFeeBps < 0 ||
            platformFeeBps > 10000
          ) {
            throw new Error("Invalid platform fee");
          }
          url.searchParams.append("platformFeeBps", platformFeeBps.toString());
        }

        const response = await fetch(url.toString(), {
          headers: jupiterHeaders(apiKey),
          credentials: "omit",
          referrerPolicy: "no-referrer",
        });
        const data = (await response.json()) as QuoteResponse & {
          error?: string;
        };

        if (!response.ok) {
          throw new Error(data.error || "Failed to get quote");
        }

        return validateQuoteResponse(data, {
          inputMint,
          outputMint,
          amount: amountInBaseUnits,
          slippageBps,
          platformFeeBps: platformFeeBps || 0,
        });
      } catch (err) {
        const errorMessage =
          err instanceof Error ? err.message : "Failed to get quote";
        setError(errorMessage);
        throw new Error(errorMessage);
      } finally {
        setLoading(false);
      }
    },
    [apiKey, platformFeeBps]
  );

  const executeSwap = useCallback(
    async (quoteResponse: QuoteResponse) => {
      if (!publicKey || !signTransaction) {
        setError("Wallet not connected");
        return null;
      }

      try {
        setLoading(true);
        setError(null);

        const validatedQuote = validateQuoteResponse(quoteResponse, {
          inputMint: parseMint(quoteResponse.inputMint, "input mint").toBase58(),
          outputMint: parseMint(
            quoteResponse.outputMint,
            "output mint"
          ).toBase58(),
          amount: quoteResponse.inAmount,
          slippageBps: quoteResponse.slippageBps,
          platformFeeBps: platformFeeBps || 0,
        });

        let feeAccount;
        if (referralKey) {
          const [feeAccountAddress] = await PublicKey.findProgramAddressSync(
            [
              Buffer.from("referral_ata"),
              parseMint(referralKey, "referral key").toBuffer(),
              parseMint(validatedQuote.inputMint, "input mint").toBuffer(),
            ],
            new PublicKey(REFERRAL_PROGRAM_ID)
          );
          feeAccount = feeAccountAddress.toString();
        }

        const headers: Record<string, string> = {
          "Content-Type": "application/json",
          ...jupiterHeaders(apiKey),
        };

        const swapResponse = await fetch("https://api.jup.ag/swap/v1/swap", {
          method: "POST",
          headers,
          credentials: "omit",
          referrerPolicy: "no-referrer",
          body: JSON.stringify({
            quoteResponse: validatedQuote,
            userPublicKey: publicKey.toString(),
            wrapAndUnwrapSol: true,
            dynamicComputeUnitLimit: true,
            feeAccount,
            dynamicSlippage: {
              maxBps: validatedQuote.slippageBps,
            },
            prioritizationFeeLamports: {
              priorityLevelWithMaxLamports: {
                maxLamports: 10000000,
                priorityLevel: "veryHigh",
              },
            },
          }),
        });

        if (!swapResponse.ok) {
          throw new Error("Failed to prepare swap transaction");
        }

        const swapPayload = (await swapResponse.json()) as SwapResponse;
        const lastValidBlockHeight = swapPayload?.lastValidBlockHeight;
        if (
          !swapPayload ||
          typeof swapPayload !== "object" ||
          typeof lastValidBlockHeight !== "number" ||
          !Number.isInteger(lastValidBlockHeight) ||
          lastValidBlockHeight <= 0
        ) {
          throw new Error("Swap transaction is missing a valid block height");
        }

        const transaction = deserializeSwapTransaction(
          swapPayload.swapTransaction
        );

        await assertSafeSwapTransaction(connection, transaction, publicKey);

        const signedTransaction = await signTransaction(transaction);
        assertSignedSwapTransaction(transaction, signedTransaction);

        const rawTransaction = signedTransaction.serialize();
        const txid = await connection.sendRawTransaction(rawTransaction, {
          skipPreflight: false,
          maxRetries: 2,
          preflightCommitment: "confirmed",
        });

        if (!isTxSignature(txid)) {
          throw new Error("Swap returned an invalid transaction signature");
        }

        const confirmation = await connection.confirmTransaction(
          {
            blockhash: transaction.message.recentBlockhash,
            lastValidBlockHeight,
            signature: txid,
          },
          "confirmed"
        );

        if (confirmation.value.err) {
          throw new Error("Swap transaction failed to confirm");
        }

        return txid;
      } catch (err) {
        const errorMessage =
          err instanceof Error ? err.message : "Failed to execute swap";
        setError(errorMessage);
        throw new Error(errorMessage);
      } finally {
        setLoading(false);
      }
    },
    [apiKey, connection, platformFeeBps, publicKey, referralKey, signTransaction]
  );

  const calculateOutputAmount = useCallback(
    async (inputToken: Token, outputToken: Token, inputAmount: number) => {
      if (!inputAmount || inputAmount <= 0) return "0";

      try {
        const quote = await getQuote(inputToken, outputToken, inputAmount);
        if (!quote) return "0";
        if (!isValidDecimals(outputToken.decimals)) {
          throw new Error("Invalid output token decimals");
        }
        return fromBaseUnits(quote.outAmount, outputToken.decimals);
      } catch (err) {
        const errorMessage =
          err instanceof Error
            ? err.message
            : "Failed to calculate output amount";
        console.error("Failed to calculate output amount:", err);
        setError(errorMessage);
        throw new Error(errorMessage);
      }
    },
    [getQuote]
  );

  const calculateMaxInput = useCallback(
    async (inputToken: Token, balance: number) => {
      if (!balance || balance <= 0) return 0;

      if (inputToken.address === WSOL_MINT) {
        const maxAmount = Math.max(
          0,
          (balance * LAMPORTS_PER_SOL - MIN_SOL_FOR_GAS) / LAMPORTS_PER_SOL
        );
        return parseFloat(maxAmount.toFixed(inputToken.decimals));
      }

      return balance;
    },
    []
  );

  return {
    getQuote,
    executeSwap,
    calculateOutputAmount,
    calculateMaxInput,
    loading,
    error,
  };
};

export { slippagePercentToBps };
