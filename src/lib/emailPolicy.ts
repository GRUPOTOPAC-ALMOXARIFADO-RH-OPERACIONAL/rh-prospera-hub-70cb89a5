export const DAPHINE_RH_EMAIL = 'adm1.matriz@topac.com.br' as const;
export const TOPAC_REPORT_CC = ['adm.matriz@topac.com.br', 'robson@topac.com.br', DAPHINE_RH_EMAIL] as const;
export const TOPAC_REPORT_SIGNATURE = 'Atenciosamente,\nAdministrador Topac RH PRO Multiempresas';
export const DAPHINE_RH_SIGNATURE = 'Atenciosamente,\nDaphine Cristina Pasquareli Rocha\nRecursos Humanos — TOPAC Matriz';
const EMAILS_REMOVIDOS = new Set(['lucilene' + '@aatconsultoria.com.br']);

export const ACCOUNTING_VANESSA = 'dp@aatconsultoria.com.br' as const;
export const ACCOUNTING_MARISA = 'marisa@aatconsultoria.com.br' as const;
export const GOIANIA_ADMIN = 'adm.gyn@topac.com.br' as const;
export const GOIANIA_ACCOUNTING = 'requisicao@incocontabilidade.com.br' as const;
// Compatibilidade com os nomes exportados antes da separação de Goiânia.
export const GOIANIA_ADMIN_EMAIL = GOIANIA_ADMIN;
export const GOIANIA_ACCOUNTING_EMAIL = GOIANIA_ACCOUNTING;

export type EmailPolicyInput = {
  to?: readonly string[];
  subject?: string;
  body?: string;
  cc?: readonly string[];
  moduleOrigin?: string;
  attachmentNames?: readonly string[];
  attachmentContentTypes?: readonly string[];
  /** E-mail da conta autenticada que está operando, não do destinatário. */
  senderEmail?: string;
};

const normalize = (value: unknown) => String(value || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase();

const REPORT_TERMS = ['relatorio', 'planilha', 'modelo 1', 'modelo 2', 'modelo 3', 'modelo 4', 'modelo 5', 'xlsx', 'csv'];

export const isReportOrSpreadsheetEmail = (input: EmailPolicyInput) => {
  const text = normalize([
    input.subject,
    input.moduleOrigin,
    ...(input.attachmentNames || []),
    ...(input.attachmentContentTypes || []),
  ].join(' '));
  return REPORT_TERMS.some((term) => text.includes(term)) ||
    text.includes('spreadsheetml') ||
    text.includes('text/csv');
};

const stripExistingSignature = (body: string) => {
  const normalized = body.replace(/\r\n/g, '\n').trim();
  const lines = normalized.split('\n');
  const signatureIndex = lines.findIndex((line) => /^\s*(atenciosamente|cordialmente|att\.?|grato|obrigado)\s*[,.:;-]?\s*$/i.test(line));
  return (signatureIndex >= 0 ? lines.slice(0, signatureIndex) : lines)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
};

const uniqueEmails = (values: readonly string[] = []) => Array.from(new Set(
  values.map((value) => String(value || '').trim().toLowerCase()).filter(Boolean).filter((email) => !EMAILS_REMOVIDOS.has(email)),
));

/** Adiciona Daphine em CC nos e-mails do TOPAC, preservando destinatários e removendo duplicidades. */
export const withDaphineCc = (to: readonly string[] = [], cc: readonly string[] = []) => {
  const recipients = uniqueEmails(to);
  return uniqueEmails([...cc, DAPHINE_RH_EMAIL]).filter((email) => !recipients.includes(email));
};

const accountingCcFor = (to: readonly string[] = []) => {
  const recipients = uniqueEmails(to);
  const goesToVanessa = recipients.includes(ACCOUNTING_VANESSA);
  const goesToMarisa = recipients.includes(ACCOUNTING_MARISA);
  const isAccounting = recipients.some((email) => email.endsWith('@aatconsultoria.com.br'));
  if (!isAccounting) return [] as string[];

  return uniqueEmails([
    ...(goesToVanessa && !goesToMarisa ? [ACCOUNTING_MARISA] : []),
    ...(goesToMarisa && !goesToVanessa ? [ACCOUNTING_VANESSA] : []),
    ...TOPAC_REPORT_CC,
  ]);
};

const getPolicyText = (input: EmailPolicyInput) => normalize([
  input.subject,
  input.body,
  input.moduleOrigin,
  ...(input.attachmentNames || []),
  ...(input.to || []),
  ...(input.cc || []),
].join(' '));

const isGoianiaContext = (input: EmailPolicyInput) => {
  const text = getPolicyText(input);
  return text.includes('goiania') || text.includes('goiana') || /\bgyn\b/.test(text) ||
    uniqueEmails([...(input.to || []), ...(input.cc || [])]).some((email) => email === GOIANIA_ADMIN || email === GOIANIA_ACCOUNTING);
};

const isRescisaoContext = (input: EmailPolicyInput) => {
  const text = getPolicyText(input);
  return text.includes('rescisao') || text.includes('rescisoes') || text.includes('desligamento');
};

const isFechamentoOuApontamentoContext = (input: EmailPolicyInput) => {
  const text = getPolicyText(input);
  return text.includes('fechamento') || text.includes('apontamento');
};

export const applyTopacEmailPolicy = (input: EmailPolicyInput) => {
  const report = isReportOrSpreadsheetEmail(input);
  const goiania = isGoianiaContext(input);
  const rescisaoGoiania = goiania && isRescisaoContext(input);
  const fechamentoOuApontamentoGoiania = goiania && isFechamentoOuApontamentoContext(input);

  let resolvedTo = uniqueEmails(input.to || []);
  if (rescisaoGoiania) {
    resolvedTo = [GOIANIA_ACCOUNTING];
  } else if (fechamentoOuApontamentoGoiania) {
    resolvedTo = uniqueEmails([...resolvedTo, GOIANIA_ACCOUNTING]);
  }

  const accountingCc = accountingCcFor(resolvedTo);
  const isDaphineRh = uniqueEmails([input.senderEmail || '']).includes(DAPHINE_RH_EMAIL);
  const mandatoryCc = uniqueEmails([
    ...(input.cc || []),
    ...accountingCc,
    ...(report ? TOPAC_REPORT_CC : []),
    ...(goiania ? [GOIANIA_ADMIN] : []),
    ...(rescisaoGoiania ? TOPAC_REPORT_CC : []),
    DAPHINE_RH_EMAIL,
    ...(isDaphineRh ? ['adm.matriz@topac.com.br'] : []),
  ]).filter((email) => !resolvedTo.includes(email));

  if (isDaphineRh) {
    const content = stripExistingSignature(String(input.body || ''));
    return {
      to: resolvedTo,
      body: `${content}${content ? '\n\n' : ''}${DAPHINE_RH_SIGNATURE}`,
      cc: mandatoryCc,
      institutional: false,
      goiania,
    };
  }

  if (!report) {
    return {
      to: resolvedTo,
      body: String(input.body || '').trim(),
      cc: mandatoryCc,
      institutional: accountingCc.length > 0 || goiania,
      goiania,
    };
  }

  const content = stripExistingSignature(String(input.body || ''));
  return {
    to: resolvedTo,
    body: `${content}${content ? '\n\n' : ''}${TOPAC_REPORT_SIGNATURE}`,
    cc: mandatoryCc,
    institutional: true,
    goiania,
  };
};
