"use client";

/** Atualiza o painel sozinho: por WebSocket e, se ele não abrir, de 10 em 10 segundos. */
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const POLL = 10_000;

export function Live({ token }: { token: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<"connecting" | "socket" | "poll">("connecting");
  const ticket = useRef(token);
  ticket.current = token; // cada atualização da página traz um bilhete novo

  useEffect(() => {
    let socket: WebSocket | null = null;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;

    const connect = () => {
      let opened = false;
      const scheme = location.protocol === "https:" ? "wss" : "ws";
      const current = new WebSocket(`${scheme}://${location.host}/api/live?t=${ticket.current}`);
      socket = current;
      const giveUp = setTimeout(() => current.close(), 5000);
      socket.onopen = () => {
        clearTimeout(giveUp);
        opened = true;
        setMode("socket");
        router.refresh(); // pega o que chegou enquanto não havia conexão
      };
      socket.onmessage = () => router.refresh();
      socket.onclose = () => {
        clearTimeout(giveUp);
        if (stopped || current !== socket) return;
        if (opened) timer = setTimeout(connect, 1000);
        else {
          setMode("poll");
          timer = setTimeout(() => {
            router.refresh();
            connect();
          }, POLL);
        }
      };
    };
    const stop = () => {
      stopped = true;
      clearTimeout(timer);
      socket?.close();
    };
    // aba escondida não segura conexão nem acorda o banco
    const onVisibility = () => {
      stop();
      if (document.hidden) return;
      stopped = false;
      connect();
    };

    if (!document.hidden) connect();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      stop();
    };
  }, [router]);

  const text = { connecting: "Conectando…", socket: "● Ao vivo", poll: "Atualizando a cada 10 s" }[mode];
  return <span className={mode === "socket" ? "adm__good" : "adm__muted"} role="status">{text}</span>;
}
