/**
 * Arquivos de relatório (PDF e planilha) gerados no navegador.
 * Usado pelo botão "Baixar" dos Relatórios (com os filtros da tela) e pelo
 * "Exportar e limpar" do armazenamento (PDF do período antes de apagar).
 */

export type TabelaRelatorio = {
  titulo: string;
  /** Linhas de contexto abaixo do título (período, filtros, quem gerou). */
  linhasInfo: string[];
  cabecalho: string[];
  linhas: string[][];
  /** Sem extensão. */
  nomeArquivo: string;
};

/** Gera e baixa o PDF (A4 deitado) com a tabela. */
export async function baixarPdf(t: TabelaRelatorio): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const autoTable = (await import("jspdf-autotable")).default;

  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const margem = 40;

  doc.setFontSize(14);
  doc.text(t.titulo, margem, 40);
  doc.setFontSize(10);
  doc.setTextColor(90);
  let y = 58;
  for (const l of t.linhasInfo) {
    const partes = doc.splitTextToSize(
      l,
      doc.internal.pageSize.getWidth() - 2 * margem,
    ) as string[];
    doc.text(partes, margem, y);
    y += 14 * partes.length;
  }
  doc.setTextColor(0);

  autoTable(doc, {
    startY: y + 2,
    head: [t.cabecalho],
    body: t.linhas,
    styles: { fontSize: 8, cellPadding: 3, overflow: "linebreak" },
    headStyles: { fillColor: [37, 47, 129], textColor: 255 },
    alternateRowStyles: { fillColor: [244, 246, 252] },
    margin: { left: margem, right: margem },
    didDrawPage: () => {
      doc.setFontSize(8);
      doc.setTextColor(120);
      doc.text(
        `Página ${doc.getNumberOfPages()}`,
        doc.internal.pageSize.getWidth() - margem,
        doc.internal.pageSize.getHeight() - 12,
        { align: "right" },
      );
      doc.setTextColor(0);
    },
  });

  if (t.linhas.length === 0) {
    doc.setFontSize(11);
    doc.text("Nenhuma reserva com esses filtros.", margem, y + 34);
  }

  doc.save(`${t.nomeArquivo}.pdf`);
}

/**
 * Baixa a planilha em CSV no formato que o Excel brasileiro abre direto:
 * separador ";" e BOM UTF-8 (para os acentos).
 */
export function baixarPlanilha(t: TabelaRelatorio): void {
  const cel = (v: string) =>
    /[";\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
  const corpo = [t.cabecalho, ...t.linhas]
    .map((l) => l.map(cel).join(";"))
    .join("\r\n");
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
