import { describe, expect, it } from 'vitest';
import {
  POST_TUTORIAL_PRO_HUB_SCENE_ID,
  STORY_BEAT_DIALOGUES,
  TUTORIAL_DIALOGUE_SCENES,
  TUTORIAL_STEP_BINDINGS,
  parseDialogueRichSpans,
} from './tutorialDialogue';
import { useGameStore } from '../store/useGameStore';

describe('Twine Multi-Dialogue Tutorial System', () => {
  it('parses every tutorial step (1..10) from Twine .twee with valid multi-turn dialogue, 1 agree + 1 help reply, and valid deep-dive scene', () => {
    for (let step = 1; step <= 10; step++) {
      const binding = TUTORIAL_STEP_BINDINGS[step as keyof typeof TUTORIAL_STEP_BINDINGS];
      expect(binding).toBeDefined();
      expect(binding.agreeReply.kind).toBe('main');
      expect(binding.helpReply.kind).toBe('question');
      expect(binding.helpReply.nextSceneId).toBeDefined();
      expect(binding.guidedChecklist.length).toBeGreaterThan(15);
      expect(
        TUTORIAL_DIALOGUE_SCENES[binding.helpReply.nextSceneId!],
        `Missing deep-dive scene ${binding.helpReply.nextSceneId} for step ${step}`
      ).toBeDefined();

      const scene = TUTORIAL_DIALOGUE_SCENES[binding.sceneId];
      expect(scene, `Missing Twine scene ${binding.sceneId} for step ${step}`).toBeDefined();
      expect(scene.turns.length).toBeGreaterThanOrEqual(2);
      for (const turn of scene.turns) {
        expect(['wibowo', 'hendra', 'rania']).toContain(turn.speaker);
        expect(turn.text.length).toBeGreaterThan(10);
        expect(turn.spans.length).toBeGreaterThan(0);
      }
    }
  });

  it('parses Act 0 intro with 3 distinct advisors (Wibowo -> Hendra -> Rania) and valid deep-dive branches', () => {
    const intro = TUTORIAL_DIALOGUE_SCENES['Act0_01_Pembukaan'];
    expect(intro).toBeDefined();
    expect(intro.turns.map((t) => t.speaker)).toEqual(['wibowo', 'hendra', 'rania']);

    const deepDives = Object.values(TUTORIAL_DIALOGUE_SCENES).filter((s) => s.isDeepDive);
    expect(deepDives.length).toBeGreaterThanOrEqual(6);
    for (const dd of deepDives) {
      expect(dd.turns.length).toBeGreaterThanOrEqual(1);
    }

    // Verify all parsed Twine choices resolve to an existing scene
    for (const scene of Object.values(TUTORIAL_DIALOGUE_SCENES)) {
      for (const choice of scene.choices) {
        expect(
          TUTORIAL_DIALOGUE_SCENES[choice.targetSceneId],
          `Broken link ${scene.id} -> ${choice.targetSceneId}`
        ).toBeDefined();
      }
    }
  });

  it('includes complete Post-Tutorial Act 7 Pro Mechanics Hub and 5 Story Beat dialogues', () => {
    const proHub = TUTORIAL_DIALOGUE_SCENES[POST_TUTORIAL_PRO_HUB_SCENE_ID];
    expect(proHub).toBeDefined();
    expect(proHub.turns.length).toBeGreaterThanOrEqual(2);
    expect(TUTORIAL_DIALOGUE_SCENES['Act7_02_Dinas_Idle'].turns.length).toBeGreaterThanOrEqual(2);
    expect(TUTORIAL_DIALOGUE_SCENES['Act7_03_Keuangan_SDM'].turns.length).toBeGreaterThanOrEqual(2);
    expect(TUTORIAL_DIALOGUE_SCENES['Act7_04_Reputasi_Waktu'].turns.length).toBeGreaterThanOrEqual(2);
    expect(TUTORIAL_DIALOGUE_SCENES['Ending_Tutorial_Lulus'].turns.length).toBe(3);

    for (const beat of Object.values(STORY_BEAT_DIALOGUES)) {
      expect(beat.turns.length).toBe(2);
    }
  });

  it('parses rich bold/italic spans safely without raw HTML tags', () => {
    const parsed = parseDialogueRichSpans(
      '"Buka <strong>Armada</strong> lalu pilih <em>Lokomotif</em> &amp; gerbong."'
    );
    expect(parsed.plainText).toBe('Buka Armada lalu pilih Lokomotif & gerbong.');
    expect(parsed.spans.some((s) => s.bold && s.text === 'Armada')).toBe(true);
    expect(parsed.spans.some((s) => s.italic && s.text === 'Lokomotif')).toBe(true);
  });

  it('transitions multi-turn dialogue state cleanly in useGameStore', () => {
    useGameStore.setState({
      dialogueSceneOverride: null,
      dialogueTurnIndex: 0,
      dialogueMinimized: false,
      postTutorialDialogueSceneId: null,
    });

    useGameStore.getState().nextDialogueTurn(3);
    expect(useGameStore.getState().dialogueTurnIndex).toBe(1);
    useGameStore.getState().nextDialogueTurn(3);
    expect(useGameStore.getState().dialogueTurnIndex).toBe(2);
    // Clamped at maxTurns - 1
    useGameStore.getState().nextDialogueTurn(3);
    expect(useGameStore.getState().dialogueTurnIndex).toBe(2);

    useGameStore.getState().prevDialogueTurn();
    expect(useGameStore.getState().dialogueTurnIndex).toBe(1);

    useGameStore.getState().setDialogueScene('Act0_DeepDive_Overview');
    expect(useGameStore.getState().dialogueSceneOverride).toBe('Act0_DeepDive_Overview');
    expect(useGameStore.getState().dialogueTurnIndex).toBe(0);

    useGameStore.getState().setDialogueMinimized(true);
    expect(useGameStore.getState().dialogueMinimized).toBe(true);

    useGameStore.getState().openPostTutorialDialogue();
    expect(useGameStore.getState().postTutorialDialogueSceneId).toBe(POST_TUTORIAL_PRO_HUB_SCENE_ID);
    expect(useGameStore.getState().dialogueMinimized).toBe(false);

    useGameStore.getState().closePostTutorialDialogue();
    expect(useGameStore.getState().postTutorialDialogueSceneId).toBeNull();
  });
});
