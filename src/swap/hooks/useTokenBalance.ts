import { useCallback, useEffect, useState } from "react";

import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";

const TOKEN_PROGRAM_ID = new PublicKey(
  "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
);
const TOKEN_2022_PROGRAM_ID = new PublicKey(
  "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"
);

import { Token } from "../utils/interfaces";
import { isValidMint, WSOL_MINT } from "../utils/validation";

async function fetchMintBalance(
  connection: ReturnType<typeof useConnection>["connection"],
  owner: PublicKey,
  mint: PublicKey,
  programId: PublicKey
): Promise<number> {
  const tokenAccounts = await connection.getParsedTokenAccountsByOwner(
    owner,
    { programId, mint },
    "finalized"
  );

  return tokenAccounts.value.reduce((total, account) => {
    const amount = account.account.data.parsed?.info?.tokenAmount?.uiAmount;
    return total + (typeof amount === "number" ? amount : 0);
  }, 0);
}

export const useTokenBalance = (token: Token | null) => {
  const { connection } = useConnection();
  const { publicKey } = useWallet();
  const [balance, setBalance] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchBalance = useCallback(async () => {
    if (!publicKey || !token || !isValidMint(token.address)) {
      setBalance(null);
      return;
    }

    try {
      setLoading(true);

      if (token.address === WSOL_MINT) {
        const lamports = await connection.getBalance(publicKey, "finalized");
        setBalance(lamports / 1_000_000_000);
      } else {
        const mint = new PublicKey(token.address);
        const [classicBalance, token2022Balance] = await Promise.all([
          fetchMintBalance(connection, publicKey, mint, TOKEN_PROGRAM_ID),
          fetchMintBalance(connection, publicKey, mint, TOKEN_2022_PROGRAM_ID),
        ]);
        setBalance(classicBalance + token2022Balance);
      }
    } catch (error) {
      console.error("Error fetching token balance:", error);
      setBalance(null);
    } finally {
      setLoading(false);
    }
  }, [connection, publicKey, token]);

  useEffect(() => {
    fetchBalance();
  }, [fetchBalance]);

  return { balance, loading, refetch: fetchBalance };
};
