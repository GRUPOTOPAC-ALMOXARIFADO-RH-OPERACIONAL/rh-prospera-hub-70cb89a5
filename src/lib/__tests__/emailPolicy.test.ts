import { describe, expect, it } from 'vitest';
import {
  applyTopacEmailPolicy,
  TOPAC_REPORT_CC,
  TOPAC_REPORT_SIGNATURE,
  DAPHINE_RH_SIGNATURE,
  DAPHINE_RH_EMAIL,
  withDaphineCc,
  GOIANIA_ADMIN,
  GOIANIA_ACCOUNTING,
  ACCOUNTING_VANESSA,
  ACCOUNTING_MARISA,
} from '@/lib/emailPolicy';

describe('applyTopacEmailPolicy', () => {
  it('padroniza assinatura e cópias de relatórios sem nome de usuário', () => {
    const result = applyTopacEmailPolicy({
      subject: 'Relatório consolidado de abastecimentos',
      body: 'Segue o relatório solicitado.\n\nAtenciosamente,\nUsuário Qualquer',
      cc: ['ROBSON@TOPAC.COM.BR'],
      attachmentNames: ['Relatorio_Consolidado_Abastecimentos_2026-08.pdf'],
      attachmentContentTypes: ['application/pdf'],
    });

    expect(result.institutional).toBe(true);
    expect(result.body).toBe(`Segue o relatório solicitado.\n\n${TOPAC_REPORT_SIGNATURE}`);
    expect(result.body).not.toContain('Usuário Qualquer');
    expect(result.cc).toEqual(expect.arrayContaining([...TOPAC_REPORT_CC]));
    expect(result.cc.filter((email) => email === 'robson@topac.com.br')).toHaveLength(1);
    expect(result.cc.filter((email) => email === 'adm.matriz@topac.com.br')).toHaveLength(1);
  });

  it('usa assinatura da Daphine e coloca Rodrigo em cópia sem perder destinatários', () => {
    const result = applyTopacEmailPolicy({
      to: ['dp@aatconsultoria.com.br'],
      cc: ['adm.matriz@topac.com.br'],
      senderEmail: 'ADM1.MATRIZ@TOPAC.COM.BR',
      subject: 'Relatório de férias',
      body: 'Encaminho relatório.\n\nAtenciosamente,\nRodrigo de Souza Sabino',
      attachmentNames: ['ferias.pdf'],
    });
    expect(result.to).toEqual(['dp@aatconsultoria.com.br']);
    expect(result.body).toBe(`Encaminho relatório.\n\n${DAPHINE_RH_SIGNATURE}`);
    expect(result.cc.filter((email) => email === 'adm.matriz@topac.com.br')).toHaveLength(1);
    expect(result.institutional).toBe(false);
  });

  it('corrige assinatura mesmo em e-mail operacional e mantém cópia do Rodrigo', () => {
    const result = applyTopacEmailPolicy({
      to: ['clinica@exemplo.com'],
      senderEmail: 'adm1.matriz@topac.com.br',
      subject: 'Solicitação de exame demissional',
      body: 'Prezados, segue solicitação.\n\nAtenciosamente,\nAdministrador Topac RH PRO Multiempresas',
    });
    expect(result.body).toBe(`Prezados, segue solicitação.\n\n${DAPHINE_RH_SIGNATURE}`);
    expect(result.cc).toContain('adm.matriz@topac.com.br');
  });

  it('adiciona Daphine em CC também no e-mail operacional enviado por outra pessoa', () => {
    const result = applyTopacEmailPolicy({
      subject: 'Mensagem operacional',
      body: 'Conteúdo operacional',
      cc: ['operacao@topac.com.br'],
    });

    expect(result).toEqual({
      to: [],
      body: 'Conteúdo operacional',
      cc: ['operacao@topac.com.br', DAPHINE_RH_EMAIL],
      institutional: false,
      goiania: false,
    });
  });

  it('mantém CC sem duplicidade quando Daphine já estava copiada', () => {
    const result = withDaphineCc(['contabilidade@exemplo.com'], [DAPHINE_RH_EMAIL, 'adm.matriz@topac.com.br']);
    expect(result).toEqual([DAPHINE_RH_EMAIL, 'adm.matriz@topac.com.br']);
  });

  it('não duplica Daphine em CC quando ela própria é destinatária principal', () => {
    expect(withDaphineCc([DAPHINE_RH_EMAIL], ['robson@topac.com.br'])).toEqual(['robson@topac.com.br']);
    const result = applyTopacEmailPolicy({ to: [DAPHINE_RH_EMAIL], cc: [], subject: 'Aviso', body: 'Olá.' });
    expect(result.cc).not.toContain(DAPHINE_RH_EMAIL);
  });
});


describe('separação da contabilidade de Goiânia', () => {
  it('encaminha rescisão de Goiânia à contabilidade correta sem duplicar cópias', () => {
    const result = applyTopacEmailPolicy({
      subject: 'Rescisão - TOPAC Goiânia',
      to: [ACCOUNTING_VANESSA],
      cc: [GOIANIA_ADMIN, GOIANIA_ADMIN, DAPHINE_RH_EMAIL],
      body: 'Solicitação de teste',
    });
    expect(result.goiania).toBe(true);
    expect(result.to).toEqual([GOIANIA_ACCOUNTING]);
    expect(result.cc).not.toContain(ACCOUNTING_MARISA);
    expect(result.cc.filter(email => email === GOIANIA_ADMIN)).toHaveLength(1);
    expect(result.cc).toEqual(expect.arrayContaining([...TOPAC_REPORT_CC]));
  });

  it('mantém destinatários da Matriz em rescisões que não são de Goiânia', () => {
    const result = applyTopacEmailPolicy({
      subject: 'Rescisão - TOPAC Matriz',
      to: [ACCOUNTING_VANESSA],
    });
    expect(result.goiania).toBe(false);
    expect(result.to).toEqual([ACCOUNTING_VANESSA]);
    expect(result.cc).toContain(ACCOUNTING_MARISA);
    expect(result.cc).not.toContain(GOIANIA_ADMIN);
  });

  it('inclui a contabilidade de Goiânia no apontamento, sem duplicar destinatários', () => {
    const result = applyTopacEmailPolicy({
      subject: 'Apontamento GYN',
      to: [GOIANIA_ACCOUNTING, GOIANIA_ACCOUNTING],
    });
    expect(result.to).toEqual([GOIANIA_ACCOUNTING]);
    expect(result.cc).toContain(GOIANIA_ADMIN);
  });
  it('mantém a política estável quando o modal aplica as regras duas vezes', () => {
    const input = { subject: 'Rescisão Goiânia', body: 'Teste', to: [ACCOUNTING_VANESSA], senderEmail: DAPHINE_RH_EMAIL };
    const first = applyTopacEmailPolicy(input);
    expect(applyTopacEmailPolicy({ ...input, to: first.to, cc: first.cc, body: first.body })).toEqual(first);
  });

  it('não reintroduz o endereço contábil descontinuado em To ou CC', () => {
    const removed = 'lucilene' + '@aatconsultoria.com.br';
    const result = applyTopacEmailPolicy({ to: [removed], cc: [removed] });
    expect(result.to).toEqual([]);
    expect(result.cc).not.toContain(removed);
  });
});
