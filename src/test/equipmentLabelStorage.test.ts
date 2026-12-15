import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadFixedPosterRow } from '@/components/EquipmentLabelGenerator';

const mocks = vi.hoisted(() => ({ from: vi.fn(), download: vi.fn(), invoke: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { storage: { from: mocks.from }, functions: { invoke: mocks.invoke } },
}));

describe('Artes fixas de etiquetas TOPAC', () => {
  const cache = new Map<number, Promise<HTMLImageElement>>();
  beforeEach(() => {
    vi.clearAllMocks();
    cache.clear();
    mocks.from.mockReturnValue({ download: mocks.download });
    mocks.download.mockResolvedValue({ data: new Blob(['ficticio'], { type: 'image/webp' }), error: null });
    const BrowserURL = URL;
    vi.stubGlobal('URL', class extends BrowserURL {
      static createObjectURL = vi.fn(() => 'blob:arte-qa');
      static revokeObjectURL = vi.fn();
    });
    vi.stubGlobal('Image', class {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_value: string) { queueMicrotask(() => this.onload?.()); }
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('lê a arte fixa pela sessão autenticada e reutiliza apenas o cache da montagem', async () => {
    const image = await loadFixedPosterRow(7, cache);
    expect(await loadFixedPosterRow(7, cache)).toBe(image);
    expect(mocks.from).toHaveBeenCalledWith('etiquetas-artes');
    expect(mocks.download).toHaveBeenCalledExactlyOnceWith('fixed/posters-row-7.webp');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:arte-qa');
    expect(mocks.invoke).not.toHaveBeenCalled();
  });

  it('falha com segurança, permite nova tentativa e jamais sincroniza/escreve automaticamente', async () => {
    mocks.download.mockResolvedValueOnce({ data: null, error: { message: 'forbidden' } });
    await expect(loadFixedPosterRow(1, cache)).rejects.toThrow('Não foi possível acessar');
    await expect(loadFixedPosterRow(1, cache)).resolves.toBeDefined();
    expect(mocks.download).toHaveBeenCalledTimes(2);
    expect(mocks.invoke).not.toHaveBeenCalled();
  });

  it('rejeita uma faixa fora das sete artes existentes', async () => {
    await expect(loadFixedPosterRow(8, cache)).rejects.toThrow('Faixa de etiquetas inválida');
    expect(mocks.download).not.toHaveBeenCalled();
  });
});
