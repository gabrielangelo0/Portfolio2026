import type { Metadata } from "next";
import { OwnerFlag } from "./OwnerFlag";
import "./admin.css";

export const metadata: Metadata = { title: "Painel de métricas", robots: { index: false, follow: false } };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    // `reader` e `aurora` são o fundo do portfólio (app/globals.css)
    <div className="reader adm">
      <div className="aurora" aria-hidden>
        <span />
        <span />
        <span />
        <span />
        <span />
      </div>
      <OwnerFlag />
      <div className="adm__inner">
        {!process.env.ANALYTICS_SECRET && (
          <p className="adm__card adm__warn">! Falta a variável ANALYTICS_SECRET: nenhuma visita está sendo gravada.</p>
        )}
        {children}
      </div>
    </div>
  );
}
