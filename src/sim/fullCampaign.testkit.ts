import { expect, it } from 'vitest';
import {
  Playthrough,
  operate,
  playToChapterEight,
  playToChapterFive,
  playToChapterFour,
  playToChapterNine,
  playToChapterSeven,
  playToChapterSix,
  playToChapterTen,
  playToOneJava,
} from './campaign.testkit';
import type { CampaignGoalId } from './campaign';
import type { HomeStationId } from './homeStations';

/** Salinan yang langsung berada di ujian chapter ini, tanpa persiapan apa pun */
async function passesUnprepared(p: Playthrough, exam: CampaignGoalId, days: number): Promise<boolean> {
  const idle = new Playthrough(
    structuredClone({ ...p.state, campaign: { ...p.state.campaign!, goalId: exam } })
  );
  await operate(idle, days, () => idle.goal !== exam);
  return idle.goal !== exam;
}

/** Seluruh misi utama dari Chapter 5 sampai tamat, dari satu stasiun awal */
export function testFullCampaign(home: HomeStationId): void {
  it(`${home}: Chapter 5 sampai 10 bisa ditamatkan, dan ujiannya tidak lulus tanpa persiapan`, { timeout: 240_000 }, async () => {
    const p = await playToChapterFive(playToChapterFour(home));
    expect(p.state.campaign!.chapter).toBe(5);

    await playToChapterSix(p);
    expect(p.state.campaign!.chapter).toBe(6);
    await playToChapterSeven(p);
    expect(p.state.campaign!.chapter).toBe(7);

    expect(await passesUnprepared(p, 'rush_hour', 5)).toBe(false);
    await playToChapterEight(p);
    expect(p.state.campaign!.chapter).toBe(8);

    expect(await passesUnprepared(p, 'lean_days', 14)).toBe(false);
    await playToChapterNine(p);
    expect(p.state.campaign!.chapter).toBe(9);

    expect(await passesUnprepared(p, 'holiday_rush', 11)).toBe(false);
    await playToChapterTen(p);
    // Percobaan pertama boleh gagal; musimnya datang lagi
    await operate(p, 14, () => p.state.campaign!.chapter > 9);
    expect(p.state.campaign!.chapter).toBe(10);

    await playToOneJava(p);
    expect(p.goal).toBe('one_java');
    // Tanpa solar, bantuan, dan jawaban keluhan
    const passive = new Playthrough(structuredClone(p.state));
    for (let day = 0; day < 9; day++) passive.tick(86_400, 120);
    expect(passive.goal).toBe('one_java');

    await operate(p, 14, () => p.goal === null);
    expect(p.goal).toBeNull();
    expect(p.events.filter((e) => e.type === 'chapter_done').map((e) => e.chapter.chapter)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });
}
