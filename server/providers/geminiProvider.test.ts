import test from 'node:test';
import assert from 'node:assert/strict';

// Exercises isConfigured() only, via the real env-var guard logic; generate() needs a live
// API key to call out to Gemini, so that path stays covered by tutorRoute.test.ts's fake generate.
test('isConfigured is false with no key, with an empty key, and with the placeholder value', async () => {
  const original = process.env.GEMINI_API_KEY;
  try {
    for (const value of [undefined, '', '  ', 'MY_GEMINI_API_KEY']) {
      if (value === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = value;
      const mod = await import(`./geminiProvider.ts?cachebust=${Math.random()}`);
      assert.equal(mod.geminiProvider.isConfigured(), false, `expected not configured for ${JSON.stringify(value)}`);
    }
  } finally {
    if (original === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = original;
  }
});

test('isConfigured is true with a real-looking key', async () => {
  const original = process.env.GEMINI_API_KEY;
  try {
    process.env.GEMINI_API_KEY = 'a-real-looking-test-key';
    const mod = await import(`./geminiProvider.ts?cachebust=${Math.random()}`);
    assert.equal(mod.geminiProvider.isConfigured(), true);
  } finally {
    if (original === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = original;
  }
});
