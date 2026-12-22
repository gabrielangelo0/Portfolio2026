/** Nomes internos (`data-track`, ids de zona e seção) em português. */
import { products, projects } from "@/lib/data";

const SECTIONS: Record<string, string> = {
  hero: "Abertura", about: "Sobre mim", products: "Produtos", stack: "Stack técnico",
  career: "Trajetória", focus: "Áreas de atuação", contact: "Contato",
};
const FIXED: Record<string, string> = {
  email: "E-mail", "drive-pill": "Ir para o 3D", "get-in-car": "Entrar no carro", "map-open": "Abrir o mapa",
  "lang:pt": "Idioma: PT", "lang:en": "Idioma: EN",
};
const KINDS: Record<string, string> = { site: "site", app: "app", store: "loja", repo: "código" };

export const zoneName = (id: string) =>
  projects.find((p) => p.id === id)?.title.pt ?? (id === "finish" ? "Linha de chegada" : id);
export const sectionName = (id: string) => SECTIONS[id] ?? id;
export const productName = (id: string) => products.find((p) => p.id === id)?.name ?? id;

export function clickName(name: string): string {
  if (FIXED[name]) return FIXED[name];
  const [kind, id, extra] = name.split(":");
  if (kind === "link") return `Link: ${id}`;
  if (kind === "shots") return `Capturas: ${productName(id)}`;
  if (kind === "product") return `${productName(id)} (${KINDS[extra] ?? extra})`;
  if (kind === "compass") return `Atalho do menu: ${zoneName(id)}`;
  if (kind === "project" || kind === "panel-link") return `Ver mais: ${zoneName(id)}`;
  return name;
}
