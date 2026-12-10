import systemScene from '../../prompts/system-scene.md?raw';
import userAnalyze from '../../prompts/user-analyze.md?raw';
import userScene from '../../prompts/user-scene.md?raw';
import repair from '../../prompts/repair.md?raw';
import fewShot from '../../prompts/few-shot.md?raw';

export const PROMPTS = { systemScene, userAnalyze, userScene, repair, fewShot };

/** {{name}} 치환 */
export function fill(tpl: string, vars: Record<string, string>): string {
  return tpl.replace(/\{\{(\w+)\}\}/g, (_, k: string) => vars[k] ?? '');
}
