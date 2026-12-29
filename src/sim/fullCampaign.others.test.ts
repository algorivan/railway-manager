import { describe } from 'vitest';
import { testFullCampaign } from './fullCampaign.testkit';

// Sekitar 40 detik per stasiun. Jalankan setelah mengubah misi atau keseimbangan: FULL_CAMPAIGN=1 npx vitest run fullCampaign
describe.runIf(process.env.FULL_CAMPAIGN)('Stasiun awal lainnya', () => {
  for (const home of ['CN', 'YK', 'SMT', 'MN', 'ML', 'JR'] as const) testFullCampaign(home);
});
