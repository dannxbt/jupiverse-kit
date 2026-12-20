import React, { useState, useEffect } from "react";

import { Token } from "../utils/interfaces";
import { safeHttpUrl } from "../../utils/safeHttpUrl";

import { Coins } from "lucide-react";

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
      referrerPolicy="no-referrer"
    />
  );
};

export default SwapTokenImage;
