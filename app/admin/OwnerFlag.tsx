"use client";

import { useEffect } from "react";

/** Quem abre o painel é o dono: este navegador deixa de ser contado. */
export function OwnerFlag() {
  useEffect(() => {
    try {
      localStorage.setItem("portfolio:owner", "1");
    } catch {
      // sem storage, as visitas deste navegador continuam contando
    }
  }, []);
  return null;
}
