import {
  AddressLookupTableAccount,
  Connection,
  PublicKey,
  VersionedTransaction,
} from "@solana/web3.js";
import { isBase64 } from "./validation";

// Public Solana program IDs used by Jupiter swaps. These are not credentials.
const JUPITER_V6_PROGRAM_ID = "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4";
const ADDRESS_LOOKUP_TABLE_PROGRAM_ID = new PublicKey(
  "AddressLookupTab1e1111111111111111111111111"
);

const ALLOWED_SWAP_PROGRAM_IDS = new Set([
  "ComputeBudget111111111111111111111111111111", // Compute Budget
  "11111111111111111111111111111111", // System Program
  "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", // SPL Token
  "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb", // Token-2022
  "ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL", // Associated Token
  "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr", // Memo v2
  "Memo1UhkJRfHyvLMcVucJwxXeuD728EqVDDwQDxFMNo", // Memo v1
  JUPITER_V6_PROGRAM_ID,
]);

export function deserializeSwapTransaction(
  swapTransaction: unknown
): VersionedTransaction {
  if (!isBase64(swapTransaction)) {
    throw new Error("Swap transaction is invalid");
  }

  try {
    const bytes = Buffer.from(swapTransaction, "base64");
    return VersionedTransaction.deserialize(bytes);
  } catch {
    throw new Error("Swap transaction could not be decoded");
  }
}

async function resolveAddressLookupTables(
  connection: Connection,
  transaction: VersionedTransaction
): Promise<AddressLookupTableAccount[]> {
  const lookups = transaction.message.addressTableLookups;
  if (lookups.length === 0) {
    return [];
  }

  const tables = await Promise.all(
    lookups.map(async (lookup) => {
      const accountInfo = await connection.getAccountInfo(lookup.accountKey);
      if (
        !accountInfo ||
        !accountInfo.owner.equals(ADDRESS_LOOKUP_TABLE_PROGRAM_ID)
      ) {
        throw new Error("Swap transaction lookup table is invalid");
      }

      return new AddressLookupTableAccount({
        key: lookup.accountKey,
        state: AddressLookupTableAccount.deserialize(accountInfo.data),
      });
    })
  );

  return tables;
}

export async function assertSafeSwapTransaction(
  connection: Connection,
  transaction: VersionedTransaction,
  userPublicKey: PublicKey
): Promise<void> {
  const lookupTables = await resolveAddressLookupTables(connection, transaction);
  const accountKeys = transaction.message.getAccountKeys({
    addressLookupTableAccounts: lookupTables,
  });

  const feePayer = accountKeys.get(0);
  if (!feePayer || !feePayer.equals(userPublicKey)) {
    throw new Error("Swap transaction fee payer does not match the connected wallet");
  }

  if (transaction.message.header.numRequiredSignatures !== 1) {
    throw new Error("Swap transaction requires unexpected signers");
  }

  const programs = new Set<string>();
  for (const instruction of transaction.message.compiledInstructions) {
    const programId = accountKeys.get(instruction.programIdIndex);
    if (!programId) {
      throw new Error("Swap transaction contains an unresolved program");
    }
    const programId58 = programId.toBase58();
    if (!ALLOWED_SWAP_PROGRAM_IDS.has(programId58)) {
      throw new Error("Swap transaction contains an unexpected program");
    }
    programs.add(programId58);
  }

  if (!programs.has(JUPITER_V6_PROGRAM_ID)) {
    throw new Error("Swap transaction is missing the Jupiter program");
  }

  const simulation = await connection.simulateTransaction(transaction, {
    sigVerify: false,
    commitment: "confirmed",
  });
  if (simulation.value.err) {
    throw new Error("Swap simulation failed");
  }
}

function bytesEqual(left: Uint8Array, right: Uint8Array): boolean {
  if (left.length !== right.length) {
    return false;
  }

  let diff = 0;
  for (let i = 0; i < left.length; i += 1) {
    diff |= left[i] ^ right[i];
  }
  return diff === 0;
}

export function assertSignedSwapTransaction(
  unsignedTransaction: VersionedTransaction,
  signedTransaction: VersionedTransaction
): void {
  if (
    !bytesEqual(
      unsignedTransaction.message.serialize(),
      signedTransaction.message.serialize()
    )
  ) {
    throw new Error(
      "Signed swap transaction does not match the validated transaction"
    );
  }

  const signature = signedTransaction.signatures[0];
  if (
    signedTransaction.signatures.length !== 1 ||
    !signature ||
    signature.every((byte) => byte === 0)
  ) {
    throw new Error("Swap transaction is missing the wallet signature");
  }
}
