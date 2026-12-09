/**
 * Texto da tarefa: a pessoa escreve texto simples; links viram clicáveis.
 * O que veio da plataforma antiga com marcação (negrito, listas, títulos)
 * aparece formatado. Tudo é escapado antes; só links http(s) viram <a>.
 */
const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function inline(s: string): string {
  return esc(s)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
    .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<i>$2</i>")
    .replace(
      /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,
      (_m, t, u) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${t}</a>`,
    )
    .replace(
      /(^|[\s(])(https?:\/\/[^\s<)]+)/g,
      (_m, a, u: string) =>
        `${a}<a href="${u}" target="_blank" rel="noopener noreferrer">${u.length > 60 ? `${u.slice(0, 57)}…` : u}</a>`,
    );
}

export function textoEmHtml(src: string | null | undefined): string {
  const out: string[] = [];
  let lista: "ul" | "ol" | null = null;
  const fechar = () => {
    if (lista) {
      out.push(`</${lista}>`);
      lista = null;
    }
  };
  const abrir = (l: "ul" | "ol") => {
    if (lista !== l) {
      fechar();
      out.push(`<${l}>`);
      lista = l;
    }
  };
  for (const linha of String(src ?? "").replace(/\r/g, "").split("\n")) {
    let m: RegExpMatchArray | null;
    if ((m = linha.match(/^(#{1,3})\s+(.*)/))) {
      fechar();
      out.push(`<p class="font-semibold">${inline(m[2])}</p>`);
    } else if ((m = linha.match(/^\s*[-*]\s+\[( |x)\]\s+(.*)/i))) {
      abrir("ul");
      out.push(`<li>${m[1].trim() ? "☑" : "☐"} ${inline(m[2])}</li>`);
    } else if ((m = linha.match(/^\s*[-*•]\s+(.*)/))) {
      abrir("ul");
      out.push(`<li>${inline(m[1])}</li>`);
    } else if ((m = linha.match(/^\s*\d+[.)]\s+(.*)/))) {
      abrir("ol");
      out.push(`<li>${inline(m[1])}</li>`);
    } else if ((m = linha.match(/^>\s?(.*)/))) {
      fechar();
      out.push(`<blockquote>${inline(m[1])}</blockquote>`);
    } else if (!linha.trim()) {
      fechar();
    } else {
      fechar();
      out.push(`<p>${inline(linha)}</p>`);
    }
  }
  fechar();
  return out.join("");
}
