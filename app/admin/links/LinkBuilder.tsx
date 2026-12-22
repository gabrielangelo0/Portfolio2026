"use client";

import { useState } from "react";

const SITE = "https://gabriel.devfly.net";
const PRESETS = [
  ["LinkedIn", "linkedin", "perfil"],
  ["Currículo", "curriculo", "pdf"],
  ["WhatsApp", "whatsapp", "mensagem"],
  ["GitHub", "github", "perfil"],
  ["E-mail", "email", "assinatura"],
] as const;

/** Muitas origens chegam sem referrer; o UTM diz de onde a pessoa veio. */
export function LinkBuilder() {
  const [page, setPage] = useState("/");
  const [source, setSource] = useState("linkedin");
  const [medium, setMedium] = useState("perfil");
  const [campaign, setCampaign] = useState("");
  const [copied, setCopied] = useState("");

  const url = new URL(page, SITE);
  for (const [key, value] of [["utm_source", source], ["utm_medium", medium], ["utm_campaign", campaign]])
    if (value.trim()) url.searchParams.set(key, value.trim());
  const link = url.toString();

  const field = (label: string, value: string, set: (v: string) => void) => (
    <label>
      <span className="adm__muted">{label}</span>
      <input value={value} onChange={(e) => set(e.target.value)} />
    </label>
  );

  return (
    <section className="adm__card">
      <h2>Gerar link rastreável</h2>
      <p className="adm__muted">Use um link diferente em cada lugar onde divulgar o portfólio.</p>
      <div className="adm__group">
        {PRESETS.map(([label, s, m]) => (
          <button key={s} className="adm__chip" onClick={() => { setSource(s); setMedium(m); }}>{label}</button>
        ))}
      </div>
      <div className="adm__form">
        <label>
          <span className="adm__muted">Página</span>
          <select value={page} onChange={(e) => setPage(e.target.value)}>
            <option value="/">Página em texto</option>
            <option value="/drive">3D</option>
          </select>
        </label>
        {field("Origem", source, setSource)}
        {field("Meio", medium, setMedium)}
        {field("Campanha (opcional)", campaign, setCampaign)}
      </div>
      <p><code className="adm__link">{link}</code></p>
      <button
        className="adm__chip"
        onClick={() => navigator.clipboard.writeText(link).then(() => setCopied(link), () => setCopied(""))}
      >
        {copied === link ? "Copiado ✓" : "Copiar link"}
      </button>
    </section>
  );
}
