import { useEffect, useState } from "react";

const TERMINAL_SCRIPT_URL = "https://terminal.jup.ag/main-v4.js";

function isTrustedTerminalScript(script: Element | null): script is HTMLScriptElement {
  return (
    script instanceof HTMLScriptElement && script.src === TERMINAL_SCRIPT_URL
  );
}

export const useScriptLoader = (
  isMounted: boolean,
  initTerminal: () => void
) => {
  const [scriptElement, setScriptElement] = useState<HTMLScriptElement | null>(
    null
  );

  useEffect(() => {
    if (!isMounted) return;

    let hasInitialized = false;

    const loadScript = () => {
      const existingScript = document.querySelector(
        `script[src="${TERMINAL_SCRIPT_URL}"]`
      );

      if (isTrustedTerminalScript(existingScript)) {
        if (!hasInitialized) {
          hasInitialized = true;
          initTerminal();
        }
        return;
      }

      const script = document.createElement("script");
      script.src = TERMINAL_SCRIPT_URL;
      script.async = true;
      script.defer = true;
      script.crossOrigin = "anonymous";
      script.referrerPolicy = "no-referrer";
      script.setAttribute("data-preload", "");
      script.onload = () => {
        if (!hasInitialized) {
          hasInitialized = true;
          initTerminal();
        }
      };
      script.onerror = (error) => {
        console.error("Failed to load Jupiter Terminal script:", error);
      };
      document.head.appendChild(script);
      setScriptElement(script);
    };

    const timeoutId = setTimeout(loadScript, 1000);

    return () => {
      clearTimeout(timeoutId);
    };
  }, [initTerminal, isMounted]);

  return { scriptElement };
};
