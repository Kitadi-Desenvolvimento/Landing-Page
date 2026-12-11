"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export default function useWizardToast() {
  const [message, setMessage] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismiss = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    setMessage("");
  }, []);

  const show = useCallback((nextMessage: string) => {
    if (timer.current !== null) clearTimeout(timer.current);
    setMessage(nextMessage);
    timer.current = setTimeout(() => {
      timer.current = null;
      setMessage("");
    }, 6000);
  }, []);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  return { message, show, dismiss };
}
