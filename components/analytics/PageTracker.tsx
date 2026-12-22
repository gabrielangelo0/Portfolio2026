"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { flush, isExcluded, onLeave, track } from "@/lib/analytics/client";
import { toColumn } from "@/lib/analytics/position";

const HEARTBEAT = 15_000;
const clamp = (n: number) => Math.round(Math.max(0, Math.min(1, n)) * 10_000) / 10_000;

function label(element: Element) {
  const text = (element.getAttribute("aria-label") || element.textContent || "").trim().replace(/\s+/g, " ");
  return `${element.tagName.toLowerCase()}${text ? `: ${text.slice(0, 60)}` : ""}`;
}

/** Cliques, rolagem, tempo, erros e desempenho. Não renderiza nada. */
export function PageTracker() {
  const pathname = usePathname();

  // erros e desempenho: uma vez por carregamento
  useEffect(() => {
    if (isExcluded()) return;
    const landing = location.pathname;
    let errors = 0;
    const report = (message: string, source = "", line = 0) => {
      if (errors++ < 5) track("error", { name: message.slice(0, 200), props: { source, line } });
    };
    const onError = (e: ErrorEvent) => report(e.message, e.filename, e.lineno);
    const onReject = (e: PromiseRejectionEvent) => report(String(e.reason));
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onReject);

    let lcp = 0;
    let cls = 0;
    const observers: PerformanceObserver[] = [];
    const observe = (type: string, each: (entry: PerformanceEntry) => void) => {
      try {
        const observer = new PerformanceObserver((list) => list.getEntries().forEach(each));
        observer.observe({ type, buffered: true });
        observers.push(observer);
      } catch {
        // navegador sem esta métrica
      }
    };
    observe("largest-contentful-paint", (e) => (lcp = e.startTime));
    observe("layout-shift", (e) => {
      const shift = e as PerformanceEntry & { value: number; hadRecentInput: boolean };
      if (!shift.hadRecentInput) cls += shift.value;
    });

    let sent = false;
    const stop = onLeave(() => {
      if (sent) return;
      sent = true;
      const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      if (nav) track("vital", { path: landing, name: "TTFB", props: { value: Math.round(nav.responseStart) } });
      if (lcp) track("vital", { path: landing, name: "LCP", props: { value: Math.round(lcp) } });
      track("vital", { path: landing, name: "CLS", props: { value: Math.round(cls * 1000) / 1000 } });
    });

    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onReject);
      observers.forEach((o) => o.disconnect());
      stop();
    };
  }, []);

  useEffect(() => {
    if (isExcluded()) return;
    track("pageview");

    const reader = document.querySelector<HTMLElement>(".reader");

    const onClick = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const element = event.target.closest("[data-track], a, button") ?? event.target;
      const name = element.getAttribute("data-track") || label(element);
      const props: Record<string, string | number | boolean> = {};
      const href = element.closest("a")?.getAttribute("href");
      if (href) {
        props.href = href;
        props.outbound = /^(https?:|mailto:)/.test(href);
      }
      // posição só do que rola com a página: menus fixos e a galeria ficam de fora
      const column = reader?.querySelector(".reader__inner")?.getBoundingClientRect();
      if (reader && column && reader.contains(event.target) && !event.target.closest(".lightbox, .drive-pill") && event.detail > 0) {
        const box = reader.getBoundingClientRect();
        props.x = toColumn(event.clientX, column.left, column.width);
        props.y = clamp((reader.scrollTop + event.clientY - box.top) / reader.scrollHeight);
      }
      track("click", { name, props });
      if (name.startsWith("shots:")) track("shot", { name: name.slice(6) });
      if (props.outbound) flush();
    };
    document.addEventListener("click", onClick, true);

    let depth = 0;
    let sentDepth = -1;
    const onScroll = () => {
      if (!reader) return;
      const seen = ((reader.scrollTop + reader.clientHeight) / reader.scrollHeight) * 100;
      depth = Math.max(depth, Math.min(100, Math.round(seen)));
    };
    reader?.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    // a seção "atual" é a que cruza o meio da tela
    const current = new Set<string>();
    const times = new Map<string, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        collect();
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).dataset.section!;
          if (entry.isIntersecting) current.add(id);
          else current.delete(id);
        }
      },
      { root: reader, rootMargin: "-49% 0px -49% 0px" },
    );
    document.querySelectorAll("[data-section]").forEach((el) => observer.observe(el));

    let active = 0;
    let last = performance.now();
    let visible = document.visibilityState === "visible";
    function collect() {
      const now = performance.now();
      if (visible) {
        active += now - last;
        current.forEach((id) => times.set(id, (times.get(id) ?? 0) + now - last));
      }
      last = now;
      visible = document.visibilityState === "visible";
    }
    const emit = () => {
      // fecha o intervalo contando como visível: ao esconder a aba o estado já mudou
      collect();
      if (active >= 500) track("engagement", { path: pathname, props: { ms: Math.round(active) } });
      times.forEach((ms, name) => ms >= 500 && track("section", { path: pathname, name, props: { ms: Math.round(ms) } }));
      if (reader && depth > sentDepth) track("scroll", { path: pathname, props: { depth: (sentDepth = depth) } });
      active = 0;
      times.clear();
    };
    const onVisibility = () => collect();
    document.addEventListener("visibilitychange", onVisibility);
    const stop = onLeave(emit);
    const heartbeat = window.setInterval(() => document.visibilityState === "visible" && emit(), HEARTBEAT);

    return () => {
      emit();
      flush();
      stop();
      window.clearInterval(heartbeat);
      observer.disconnect();
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("visibilitychange", onVisibility);
      reader?.removeEventListener("scroll", onScroll);
    };
  }, [pathname]);

  return null;
}
