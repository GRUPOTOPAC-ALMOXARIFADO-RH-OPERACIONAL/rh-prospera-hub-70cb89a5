import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const entry = readFileSync('src/app-mecanico/pages/AbastecimentoPage.tsx', 'utf8');
const page = readFileSync('src/app-mecanico/pages/AbastecimentoPageV4.tsx', 'utf8');
const migration = readFileSync('supabase/migrations/20260612120000_abastecimentos_vinculo_recibo_pdf.sql', 'utf8');
const storageMigration = readFileSync('supabase/migrations/20260612153000_app_mecanico_storage_upload_permissions.sql', 'utf8');
const functionsConfig = readFileSync('supabase/config.toml', 'utf8');
const ocrFunction = readFileSync('supabase/functions/ocr-bomba-combustivel/index.ts', 'utf8');
const currentOcr = readFileSync('supabase/functions/topac-abastecimento-leitura/index.ts', 'utf8');
const provider = readFileSync('api/abastecimento-ocr.ts', 'utf8');

describe('fluxo V4 do abastecimento mecânico', () => {
  it('valida a implementação realmente exportada e a autorização', () => {
    expect(entry).toContain('AbastecimentoPageV4');
    expect(page).not.toMatch(/^(<<<<<<<|=======|>>>>>>>)/m);
    expect(page).toContain('app_mecanico_abastecimento_contexto');
    expect(page).toContain('autorizacao.status !== "autorizado"');
    expect(page).toContain('current.status !== "autorizado"');
  });
  it('exige bomba, painel, recibo e GPS, nessa sequência', () => {
    expect(page.indexOf('{step === "bomba"')).toBeLessThan(page.indexOf('{step === "painel"'));
    expect(page.indexOf('{step === "painel"')).toBeLessThan(page.indexOf('{step === "recibo"'));
    expect(page).toContain('!fotoBombaUrl || !fotoPainelUrl || !fotoReciboUrl');
    expect(page).toContain('location.latitude == null || location.longitude == null');
    expect(page).toContain('app_mecanico_finalizar_abastecimento_fotografico_v2');
    expect(page).toContain('app_mecanico_abastecimento_fotos_salvas');
  });
  it('gera, vincula, visualiza, baixa e compartilha PDF', () => {
    expect(page).toContain('gerarCupomAbastecimentoPdf');
    expect(page).toContain('app_mecanico_vincular_recibo_pdf');
    expect(page).toContain('Compartilhar PDF');
    expect(page).toContain('Visualizar PDF');
    expect(page).toContain('Baixar PDF');
    expect(migration).toContain('ADD COLUMN IF NOT EXISTS recibo_pdf_url text');
    expect(migration).toContain('AND acesso_externo_id = v.id');
    expect(migration).toContain('GRANT EXECUTE ON FUNCTION public.app_mecanico_vincular_recibo_pdf(uuid, uuid, text)');
  });
  it('valida identidade e fotos antes de OCR e restringe uploads ao acesso ativo', () => {
    expect(functionsConfig).toContain('[functions.ocr-bomba-combustivel]');
    expect(ocrFunction).toContain('/auth/v1/user');
    expect(ocrFunction).toContain('await authorized(req)');
    expect(ocrFunction).toContain('await analyzeImage(imageUrl, tipo)');
    expect(ocrFunction.indexOf('await authorized(req)')).toBeLessThan(ocrFunction.indexOf('await analyzeImage(imageUrl, tipo)'));
    expect(currentOcr).toContain('app_mecanico_abastecimento_fotos_salvas');
    expect(currentOcr.indexOf('fotos_nao_autorizadas')).toBeLessThan(currentOcr.indexOf('const [pumpRaw'));
    expect(provider).toContain('timingSafeEqual(got, expected)');
    expect(storageMigration).toContain("acesso.modulo = 'mecanico'");
    expect(storageMigration).toContain("acesso.status = 'ativo'");
    expect(storageMigration).toContain("v_extension NOT IN ('jpg', 'jpeg', 'png', 'webp', 'pdf')");
  });
});
