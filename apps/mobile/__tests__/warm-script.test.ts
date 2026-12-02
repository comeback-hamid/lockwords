import { api } from '@/auth/boot';
import { warmKaiScript } from '@/onboarding/warm-script';

jest.mock('@/auth/boot', () => ({ api: { fetchKaiScript: jest.fn(() => Promise.resolve({ native: {}, learning: {} })) } }));
const fetchKaiScript = api.fetchKaiScript as jest.Mock;

describe('warmKaiScript: Kai’s lines are asked for before the chat opens', () => {
  beforeEach(() => fetchKaiScript.mockClear());
  it('asks for the two languages', () => {
    warmKaiScript({ code: 'fa', name: 'Persian' }, { code: 'en', name: 'English' });
    return Promise.resolve().then(() => expect(fetchKaiScript).toHaveBeenCalledWith('Persian', 'English'));
  });
  it('asks nothing when both are English or one is missing', async () => {
    warmKaiScript({ code: 'en', name: 'English' }, { code: 'en', name: 'English' });
    warmKaiScript(null, { code: 'en', name: 'English' });
    await Promise.resolve();
    expect(fetchKaiScript).not.toHaveBeenCalled();
  });
  it('a failed call is silent', async () => {
    fetchKaiScript.mockRejectedValueOnce(new Error('offline'));
    expect(() => warmKaiScript({ code: 'fa', name: 'Persian' }, { code: 'en', name: 'English' })).not.toThrow();
    await Promise.resolve();
  });
});
