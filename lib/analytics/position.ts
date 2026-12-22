/**
 * A posição horizontal é relativa à coluna de conteúdo, que tem largura máxima
 * e fica centrada: fração da janela inteira cairia no lugar errado em outra tela.
 */
export const toColumn = (clientX: number, left: number, width: number) =>
  Math.round(((clientX - left) / width) * 10_000) / 10_000;

export const fromColumn = (x: number, left: number, width: number) => Math.round(left + x * width);
