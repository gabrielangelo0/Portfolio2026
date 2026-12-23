"use client";

/** Liga a contagem das visitas deste navegador, para o dono testar o painel. */
import { useEffect, useState } from "react";
import { countsOwner, setCountOwner } from "@/lib/analytics/client";

export function CountMe() {
  const [on, setOn] = useState(false);
  useEffect(() => setOn(countsOwner()), []);
  return (
    <button
      type="button"
      className="adm__chip"
      aria-pressed={on}
      title="Vale só para este navegador. Recarregue o portfólio se ele já estiver aberto."
      onClick={() => {
        setCountOwner(!on);
        setOn(countsOwner());
      }}
    >
      Contar as minhas visitas: {on ? "sim" : "não"}
    </button>
  );
}
