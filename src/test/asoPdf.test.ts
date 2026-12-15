import { describe, expect, it } from 'vitest';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { gerarAutorizacaoExameAdmissionalPdf } from '@/lib/pdfGenerator';

const blobToUint8Array = (blob: Blob) => new Promise<Uint8Array>((resolve, reject) => {
  const reader = new FileReader();
  reader.onerror = () => reject(reader.error);
  reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
  reader.readAsArrayBuffer(blob);
});

const extractPdfText = async (blob: Blob) => {
  const pdf = await getDocument({ data: await blobToUint8Array(blob) }).promise;
  const pages: string[] = [];
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();
    pages.push(content.items.map(item => ('str' in item ? item.str : '')).join(' '));
  }
  return pages.join(' ');
};

describe('PDF padrão ASMETRO Goiânia para ASO', () => {
  it('gera a autorização preenchida para funcionário fictício', async () => {
    const { blob, fileName } = gerarAutorizacaoExameAdmissionalPdf({
      empresa: 'TOPAC FILIAL GOIANIA',
      cnpj: '07.291.648/0003-75',
      nome: 'FUNCIONARIO FICTICIO',
      cpf: '000.000.000-00',
      funcao: 'AUXILIAR ADMINISTRATIVO',
      dataAdmissao: '2025-05-21',
      dataNascimento: '1995-04-18',
      setorGhe: 'ADMINISTRATIVO',
      dataExame: '2026-06-20',
      tipoExame: 'Periódico',
      obraLocal: 'TOPAC FILIAL GOIANIA',
      trabalhoAltura: true,
      espacoConfinado: false,
      toxicologico: true,
      responsavelContato: 'RESPONSAVEL TESTE - RH TOPAC',
      clinica: 'ASMETRO - Medicina do Trabalho, Rua 18, nº 247, Setor Central, Goiânia - GO, CEP 74030-040',
    });

    const text = await extractPdfText(blob);

    expect(fileName).toContain('GUIA ASMETRO GOIANIA - FUNCIONARIO FICTICIO');
    expect(blob.size).toBeGreaterThan(20_000);
    expect(text).toContain('AUTORIZACAO DE EXAMES');
    expect(text).toContain('TOPAC FILIAL GOIANIA');
    expect(text).toContain('FUNCIONARIO FICTICIO');
    expect(text).toContain('000.000.000-00');
    expect(text).toContain('PERIODICO');
    expect(text).toContain('RUA 18, No 247');
    expect(text).toContain('CENTRO - GOIANIA');
    expect(text).toMatch(/TRABALHO EM ALTURA\s+\( X \) SIM/);
    expect(text).toMatch(/ESPACO CONFINADO\s+\( \) SIM \( X \) NAO/);
    expect(text).toMatch(/EXAME TOXICOLOGICO\s+\( X \) SIM/);
    expect(text).toContain('RESPONSAVEL TESTE - RH TOPAC');
  });
});
