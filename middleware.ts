import { NextResponse, type NextRequest } from "next/server";

/** Autenticação básica do navegador: nenhuma sessão, nenhum cookie. */
export function middleware(request: NextRequest) {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) return new NextResponse("Painel fechado: defina ADMIN_PASSWORD.", { status: 503 });

  const [scheme, encoded] = (request.headers.get("authorization") ?? "").split(" ");
  if (scheme === "Basic" && encoded) {
    try {
      const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
      const decoded = new TextDecoder().decode(bytes);
      if (same(decoded.slice(decoded.indexOf(":") + 1), password)) return NextResponse.next();
    } catch {
      // cabeçalho malformado cai no 401
    }
  }
  return new NextResponse("Acesso restrito.", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Painel", charset="UTF-8"' },
  });
}

/** Comparação sem atalho no primeiro caractere diferente. */
function same(a: string, b: string) {
  let diff = a.length ^ b.length;
  for (let i = 0; i < b.length; i++) diff |= (a.charCodeAt(i) || 0) ^ b.charCodeAt(i);
  return diff === 0;
}

export const config = { matcher: ["/admin/:path*"] };
