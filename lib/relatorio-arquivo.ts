/**
 * Arquivos de relatório (PDF e planilha) gerados no navegador.
 * Usado pelo botão "Baixar" dos Relatórios (seções que a pessoa escolhe, com
 * os filtros da tela) e pelo "Exportar e limpar" do armazenamento.
 */

export type SecaoRelatorio = {
  /** Título da seção (omitido quando o arquivo tem uma seção só). */
  titulo?: string;
  /** Vazio = tabela sem linha de cabeçalho (ex.: grade de números). */
  cabecalho: string[];
  linhas: string[][];
};

export type ArquivoRelatorio = {
  titulo: string;
  /** Linhas de contexto abaixo do título (período, filtros, quem gerou). */
  linhasInfo: string[];
  secoes: SecaoRelatorio[];
  /** Sem extensão. */
  nomeArquivo: string;
  /** Página em pé (o padrão é deitada). */
  emPe?: boolean;
};

/** Gera e baixa o PDF (A4, deitado ou em pé), uma tabela por seção. */
export async function baixarPdf(t: ArquivoRelatorio): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const autoTable = (await import("jspdf-autotable")).default;

  const doc = new jsPDF({ orientation: t.emPe ? "portrait" : "landscape", unit: "pt", format: "a4" });
  const margem = 40;
  const largura = doc.internal.pageSize.getWidth();
  const altura = doc.internal.pageSize.getHeight();

  doc.setFontSize(14);
  doc.text(t.titulo, margem, 40);
  doc.setFontSize(10);
  doc.setTextColor(90);
  let y = 58;
  for (const l of t.linhasInfo) {
    const partes = doc.splitTextToSize(l, largura - 2 * margem) as string[];
    doc.text(partes, margem, y);
    y += 14 * partes.length;
  }
  doc.setTextColor(0);
  y += 6;

  for (const s of t.secoes) {
    if (s.titulo) {
      if (y > altura - 90) {
        doc.addPage();
        y = 40;
      }
      doc.setFontSize(12);
      doc.text(s.titulo, margem, y + 8);
      y += 16;
    }
    if (s.linhas.length === 0) {
      doc.setFontSize(10);
      doc.setTextColor(110);
      doc.text("Nada com esses filtros.", margem, y + 10);
      doc.setTextColor(0);
      y += 30;
      continue;
    }
    autoTable(doc, {
      startY: y,
      head: s.cabecalho.length ? [s.cabecalho] : undefined,
      body: s.linhas,
      styles: { fontSize: 8, cellPadding: 3, overflow: "linebreak" },
      headStyles: { fillColor: [37, 47, 129], textColor: 255 },
      alternateRowStyles: { fillColor: [244, 246, 252] },
      margin: { left: margem, right: margem },
    });
    // jspdf-autotable guarda a posição final da última tabela no doc.
    y =
      (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable
        .finalY + 22;
  }

  const paginas = doc.getNumberOfPages();
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(120);
    doc.text(`Página ${i} de ${paginas}`, largura - margem, altura - 12, {
      align: "right",
    });
  }

  doc.save(`${t.nomeArquivo}.pdf`);
}

/**
 * Baixa a planilha em CSV no formato que o Excel brasileiro abre direto:
 * separador ";" e BOM UTF-8 (para os acentos). Seções separadas por uma
 * linha em branco e o título da seção.
 */
export function baixarPlanilha(t: ArquivoRelatorio): void {
  const cel = (v: string) =>
    /[";\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
  const linhas: string[][] = [[t.titulo], ...t.linhasInfo.map((l) => [l])];
  for (const s of t.secoes) {
    linhas.push([]);
    if (s.titulo) linhas.push([s.titulo]);
    linhas.push(s.cabecalho, ...s.linhas);
  }
  const corpo = linhas.map((l) => l.map(cel).join(";")).join("\r\n");
  const blob = new Blob(["﻿" + corpo], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${t.nomeArquivo}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
