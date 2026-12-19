import { IntegratedTerminal } from "jupiverse-kit";
import { toast } from "sonner";

export default function IntegratedTerminalDemo() {
  return (
      <IntegratedTerminal
        rpcUrl={
          process.env.NEXT_PUBLIC_RPC_URL ||
          "https://api.mainnet-beta.solana.com"
        }
        onSuccess={({ txid }) => {
          toast.success("Swap successful: " + txid);
        }}
        onSwapError={({ error }) => {
          toast.error(
            `Error: ${error?.toString() || "An unknown error occurred"}`
          );
        }}
        containerStyles={{
          width: "400px",
          height: "500px",
        }}
      />
  );
}
