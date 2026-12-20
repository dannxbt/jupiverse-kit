import { useEffect, useState } from "react";
import { Token } from "../utils/interfaces";
import { jupiterHeaders, sanitizeToken } from "../utils/validation";

interface UseTokensOptions {
  apiKey?: string;
}

interface JupiterTokenV2 {
  id?: string;
  address?: string;
  name?: string;
  symbol?: string;
  decimals?: number;
  icon?: string | null;
  logoURI?: string;
  tags?: string[] | null;
  freezeAuthority?: string | null;
  mintAuthority?: string | null;
  freeze_authority?: string | null;
  mint_authority?: string | null;
  daily_volume?: number;
}

function mapToken(raw: JupiterTokenV2): Token | null {
  const address = raw.address ?? raw.id;
  return sanitizeToken({
    address: typeof address === "string" ? address : "",
    name: typeof raw.name === "string" ? raw.name : "",
    symbol: typeof raw.symbol === "string" ? raw.symbol : "",
    decimals: typeof raw.decimals === "number" ? raw.decimals : Number.NaN,
    logoURI: raw.logoURI ?? raw.icon ?? "",
    tags: Array.isArray(raw.tags) ? raw.tags : [],
    daily_volume: typeof raw.daily_volume === "number" ? raw.daily_volume : 0,
    freeze_authority: raw.freeze_authority ?? raw.freezeAuthority ?? null,
    mint_authority: raw.mint_authority ?? raw.mintAuthority ?? null,
  });
}

export const useTokens = ({ apiKey }: UseTokensOptions = {}) => {
  const [tokens, setTokens] = useState<Token[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchTokens = async () => {
      try {
        setLoading(true);
        const response = await fetch(
          "https://api.jup.ag/tokens/v2/tag?query=verified",
          {
            headers: jupiterHeaders(apiKey),
            credentials: "omit",
            referrerPolicy: "no-referrer",
          }
        );
        if (!response.ok) {
          throw new Error("Failed to fetch tokens");
        }
        const data = await response.json();
        if (!Array.isArray(data)) {
          throw new Error("Failed to fetch tokens");
        }
        setTokens(
          data.map(mapToken).filter((token): token is Token => token !== null)
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to fetch tokens");
      } finally {
        setLoading(false);
      }
    };

    fetchTokens();
  }, [apiKey]);

  return { tokens, loading, error };
};
