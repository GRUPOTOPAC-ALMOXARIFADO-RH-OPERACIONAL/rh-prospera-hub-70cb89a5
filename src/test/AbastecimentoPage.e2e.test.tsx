import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AbastecimentoPage from '@/app-mecanico/pages/AbastecimentoPage';

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(), invoke: vi.fn(), upload: vi.fn(), pdf: vi.fn(), geo: vi.fn(), share: vi.fn(),
  error: vi.fn(), success: vi.fn(), warning: vi.fn(),
}));
vi.mock('@/app-mecanico/MecanicoAppContext', () => ({
  useMecanicoApp: () => ({ mecanico: { acesso_id: 'acesso-teste', nome: 'Mecânico Teste', empresa: 'TOPAC', filial: 'Praia Grande' } }),
}));
vi.mock('@/lib/browserGeo', () => ({ getBrowserLocation: mocks.geo }));
vi.mock('@/app-mecanico/lib/upload', () => ({ uploadFoto: mocks.upload }));
vi.mock('@/app-mecanico/lib/abastecimentoPdf', () => ({ gerarCupomAbastecimentoPdf: mocks.pdf }));
vi.mock('sonner', () => ({ toast: { success: mocks.success, error: mocks.error, warning: mocks.warning, info: vi.fn() } }));
vi.mock('@/app-mecanico/components/CameraCapture', () => ({
  default: ({ open, title, onCapture, onClose }: { open: boolean; title: string; onCapture: (blob: Blob) => Promise<void>; onClose: () => void }) =>
    open ? <button onClick={async () => { await onCapture(new Blob([title], { type: 'image/jpeg' })); onClose(); }}>Capturar {title}</button> : null,
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: mocks.rpc,
    functions: { invoke: mocks.invoke },
    storage: { from: () => ({ getPublicUrl: (path: string) => ({ data: { publicUrl: 'https://qa.example.test/' + path } }) }) },
  },
}));

const auth = { id: 'autorizacao-teste', app_request_id: 'AB-TESTE', placa: 'ABC1D23', combustivel: 'Diesel S10',
  posto_nome: 'Posto Teste', posto_codigo: 'P-1', status: 'autorizado' };
const posto = { codigo: 'P-1', nome: 'Posto Teste' };
let status: string;
let savedPhotos: Record<string, string>;

const ok = (data: Record<string, unknown>) => ({ data: { ok: true, ...data }, error: null });
const isFinalization = (name: string) => name === 'app_mecanico_finalizar_abastecimento_fotografico_v2';
async function click(name: string | RegExp) {
  fireEvent.click(await screen.findByRole('button', { name }));
}
async function captureAll() {
  await click('Iniciar abastecimento');
  await click('Tirar foto da bomba');
  await click('Capturar Foto da Bomba');
  await click('Tirar foto do painel/KM');
  await click('Capturar Painel do Carro / KM');
  await click('Tirar foto do recibo');
  await click('Capturar Recibo do Posto');
  await screen.findByText('3 fotos prontas');
}

describe('AbastecimentoPage V4 — autorização, fotografias, GPS e recibo', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    status = 'autorizado';
    savedPhotos = {};
    mocks.geo.mockResolvedValue({ latitude: -23.9, longitude: -46.4 });
    mocks.upload.mockImplementation(async (_bucket, _access, prefix) => 'https://qa.example.test/' + prefix);
    mocks.pdf.mockResolvedValue({ blob: new Blob(['PDF'], { type: 'application/pdf' }), fileName: 'recibo-teste.pdf' });
    mocks.invoke.mockResolvedValue({ data: { ok: true }, error: null });
    mocks.share.mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', { configurable: true, value: mocks.share });
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
    mocks.rpc.mockImplementation(async (name: string) => {
      if (name === 'app_mecanico_abastecimento_contexto') return ok({
        mecanico: { nome: 'Mecânico Teste', empresa: 'TOPAC', filial: 'Praia Grande' },
        veiculos: [{ placa: 'ABC1D23', descricao: 'Veículo teste' }], veiculo_fixo: 'ABC1D23',
        postos: [posto], solicitacao_ativa: { ...auth, status },
      });
      if (name === 'app_mecanico_abastecimento_fotos_salvas') return ok(savedPhotos);
      if (name === 'app_mecanico_status_abastecimento') return ok({ authorization: { ...auth, status }, posto });
      if (isFinalization(name)) return ok({ id: 'abastecimento-teste' });
      if (name === 'app_mecanico_vincular_recibo_pdf') return ok({});
      throw new Error('RPC inesperada: ' + name);
    });
  });
  afterEach(cleanup);

  it('salva as três fotos, GPS, gera PDF, vincula e compartilha sem duplicar a finalização', async () => {
    render(<AbastecimentoPage />);
    await captureAll();
    expect(mocks.upload.mock.calls.map(c => c[2])).toEqual(['bomba-autorizacao-teste', 'painel-autorizacao-teste', 'recibo-posto-autorizacao-teste']);
    await click('Finalizar e gerar recibo');
    await screen.findByText('Abastecimento concluído');
    await waitFor(() => expect(mocks.rpc).toHaveBeenCalledWith('app_mecanico_vincular_recibo_pdf', {
      p_acesso_id: 'acesso-teste', p_abastecimento_id: 'abastecimento-teste', p_recibo_pdf_url: 'https://qa.example.test/recibo-abastecimento-teste',
    }));
    expect(mocks.rpc).toHaveBeenCalledWith('app_mecanico_finalizar_abastecimento_fotografico_v2', {
      p_acesso_id: 'acesso-teste', p_autorizacao_id: 'autorizacao-teste',
      p_foto_bomba_url: 'https://qa.example.test/bomba-autorizacao-teste',
      p_foto_painel_url: 'https://qa.example.test/painel-autorizacao-teste',
      p_foto_recibo_url: 'https://qa.example.test/recibo-posto-autorizacao-teste',
      p_latitude: -23.9, p_longitude: -46.4, p_endereco: null,
    });
    expect(mocks.pdf).toHaveBeenCalledWith(expect.objectContaining({ id: 'abastecimento-teste', latitude: -23.9, longitude: -46.4 }));
    await click('Compartilhar PDF');
    await waitFor(() => expect(mocks.share).toHaveBeenCalledWith(expect.objectContaining({ files: [expect.any(File)] })));
    expect(mocks.rpc.mock.calls.filter(c => isFinalization(c[0]))).toHaveLength(1);
  });

  it('bloqueia fotos e finalização até a administração liberar', async () => {
    status = 'pendente';
    render(<AbastecimentoPage />);
    await screen.findByText('Aguardando liberação');
    expect(screen.queryByRole('button', { name: 'Iniciar abastecimento' })).not.toBeInTheDocument();
    expect(mocks.upload).not.toHaveBeenCalled();
    expect(mocks.rpc.mock.calls.some(c => isFinalization(c[0]))).toBe(false);
    status = 'autorizado';
    await click('Verificar liberação');
    expect(await screen.findByRole('button', { name: 'Iniciar abastecimento' })).toBeEnabled();
  });

  it('retoma todas as fotos persistidas, exige GPS e não grava se estiver ausente', async () => {
    savedPhotos = { bomba_path: 'bomba.jpg', painel_path: 'painel.jpg', recibo_path: 'recibo.jpg' };
    mocks.geo.mockResolvedValue({ latitude: null, longitude: null });
    render(<AbastecimentoPage />);
    await screen.findByText('3 fotos prontas');
    expect(mocks.upload).not.toHaveBeenCalled();
    await click('Finalizar e gerar recibo');
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith(expect.stringContaining('GPS é obrigatório')));
    expect(mocks.rpc.mock.calls.some(c => isFinalization(c[0]))).toBe(false);
    expect(mocks.pdf).not.toHaveBeenCalled();
  });

  it('não repete o abastecimento quando apenas o upload do PDF falha', async () => {
    savedPhotos = { bomba_path: 'bomba.jpg', painel_path: 'painel.jpg', recibo_path: 'recibo.jpg' };
    mocks.upload.mockRejectedValueOnce(new Error('Falha de rede'));
    render(<AbastecimentoPage />);
    await click('Finalizar e gerar recibo');
    await screen.findByText('Abastecimento concluído');
    await waitFor(() => expect(mocks.warning).toHaveBeenCalled());
    expect(screen.getByRole('button', { name: 'Compartilhar PDF' })).toBeEnabled();
    expect(mocks.rpc.mock.calls.filter(c => isFinalization(c[0]))).toHaveLength(1);
  });
});
