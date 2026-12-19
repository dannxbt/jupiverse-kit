import React, { useState, useEffect } from "react";

import { Token } from "../utils/interfaces";

import { Coins } from "lucide-react";

function safeHttpUrl(url: string | undefined): string | undefined {
  if (!url) return undefined;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

const SwapTokenImage = ({ token }: { token: Token }) => {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [token.logoURI]);

  const logoURI = safeHttpUrl(token.logoURI);

  if (!logoURI || imgError) {
    return <Coins className="h-4 w-4 text-muted-foreground" />;
  }

  return (
    <img
      src={logoURI}
      alt={token.symbol}
      className="w-full h-full object-cover"
      onError={() => setImgError(true)}
      loading="lazy"
      crossOrigin="anonymous"
    />
  );
};

export default SwapTokenImage;
