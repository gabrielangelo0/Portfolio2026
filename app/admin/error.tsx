"use client";

export default function AdminError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="adm__card">
      <h2>Não foi possível ler o banco</h2>
      <p className="adm__muted">Confira a DATABASE_URL e se o banco está no ar. O site público não é afetado.</p>
      <button className="adm__chip" onClick={reset}>Tentar de novo</button>
    </div>
  );
}
