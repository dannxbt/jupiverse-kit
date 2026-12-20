import { create } from "zustand";
import { persist } from "zustand/middleware";
import { SwapState, SwapActions } from "../utils/interfaces";
import {
  clampSlippage,
  isValidMint,
  sanitizeAmountInput,
  sanitizeToken,
} from "../utils/validation";

const initialState: SwapState = {
  tokenFrom: null,
  tokenTo: null,
  persistedTokenFromAddress: null,
  persistedTokenToAddress: null,
  amountFrom: "",
  amountTo: "",
  slippage: 3,
  quoteResponse: null,
  isCalculating: false,
  isSwapping: false,
  isFromDialogOpen: false,
  isToDialogOpen: false,
  error: null,
};

interface PersistedSwapState {
  tokenFromAddress?: string | null;
  tokenToAddress?: string | null;
  tokenFrom?: { address?: string } | null;
  tokenTo?: { address?: string } | null;
  amountFrom?: string;
  amountTo?: string;
  slippage?: number;
}

function persistedAddress(
  address: unknown,
  legacyToken: { address?: string } | null | undefined
): string | null {
  if (isValidMint(address)) {
    return address;
  }
  if (legacyToken && isValidMint(legacyToken.address)) {
    return legacyToken.address;
  }
  return null;
}

export const useSwapStore = create<SwapState & SwapActions>()(
  persist(
    (set, get) => ({
      ...initialState,

      setTokenFrom: (token) => {
        const sanitized = sanitizeToken(token);
        set({
          tokenFrom: sanitized,
          persistedTokenFromAddress: sanitized?.address ?? null,
        });
      },
      setTokenTo: (token) => {
        const sanitized = sanitizeToken(token);
        set({
          tokenTo: sanitized,
          persistedTokenToAddress: sanitized?.address ?? null,
        });
      },
      setAmountFrom: (amount) => {
        if (amount !== "" && !/^\d*\.?\d*$/.test(amount)) {
          return;
        }

        set({ amountFrom: amount });

        if (!amount || amount === "." || Number(amount) <= 0) {
          set({ amountTo: "0", quoteResponse: null });
        }
      },
      setAmountTo: (amount) => set({ amountTo: amount }),
      setSlippage: (slippage) => set({ slippage: clampSlippage(slippage) }),
      setQuoteResponse: (quote) => set({ quoteResponse: quote }),
      setIsCalculating: (isCalculating) => set({ isCalculating }),
      setIsSwapping: (isSwapping) => set({ isSwapping }),
      setIsFromDialogOpen: (isOpen) => set({ isFromDialogOpen: isOpen }),
      setIsToDialogOpen: (isOpen) => set({ isToDialogOpen: isOpen }),
      setError: (error) => {
        set({ error });
        if (error) {
          set({ amountTo: "", quoteResponse: null });
        }
      },

      reset: () => {
        const { tokenFrom, tokenTo, persistedTokenFromAddress, persistedTokenToAddress } =
          get();
        set({
          ...initialState,
          tokenFrom,
          tokenTo,
          persistedTokenFromAddress,
          persistedTokenToAddress,
        });
      },

      resetAmounts: () =>
        set({
          amountFrom: "",
          amountTo: "",
          quoteResponse: null,
          error: null,
        }),

      swapTokens: () => {
        const { tokenFrom, tokenTo, amountFrom, amountTo } = get();
        set({
          tokenFrom: tokenTo,
          tokenTo: tokenFrom,
          persistedTokenFromAddress: tokenTo?.address ?? null,
          persistedTokenToAddress: tokenFrom?.address ?? null,
          amountFrom: amountTo,
          amountTo: amountFrom,
        });
      },
    }),
    {
      name: "swap-storage",
      version: 2,
      partialize: (state) => ({
        tokenFromAddress: state.tokenFrom?.address ?? state.persistedTokenFromAddress,
        tokenToAddress: state.tokenTo?.address ?? state.persistedTokenToAddress,
        amountFrom: sanitizeAmountInput(state.amountFrom),
        amountTo: sanitizeAmountInput(state.amountTo),
        slippage: clampSlippage(state.slippage),
      }),
      merge: (persistedState, currentState) => {
        const persisted = (persistedState ?? {}) as PersistedSwapState;
        return {
          ...currentState,
          tokenFrom: null,
          tokenTo: null,
          persistedTokenFromAddress: persistedAddress(
            persisted.tokenFromAddress,
            persisted.tokenFrom
          ),
          persistedTokenToAddress: persistedAddress(
            persisted.tokenToAddress,
            persisted.tokenTo
          ),
          amountFrom: sanitizeAmountInput(persisted.amountFrom),
          amountTo: sanitizeAmountInput(persisted.amountTo),
          slippage: clampSlippage(persisted.slippage ?? currentState.slippage),
        };
      },
    }
  )
);

export const useSwapSelector = <T>(selector: (state: SwapState) => T) =>
  useSwapStore(selector);
