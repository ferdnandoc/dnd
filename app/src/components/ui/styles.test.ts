import { describe, expect, it } from 'vitest';
import { buttonClasses, noticeClasses } from '@/components/ui/styles';

describe('ui class recipes', () => {
  it('keeps a 44 px touch target and a variant color on every button', () => {
    expect(buttonClasses('primary')).toContain('min-h-11');
    expect(buttonClasses('primary')).toContain('bg-teal');
    expect(buttonClasses('danger')).toContain('bg-danger');
    expect(buttonClasses('secondary', 'w-full')).toMatch(/w-full$/);
  });
  it('never uses ember (reserved for the game master layer) in shared components', () => {
    for (const v of ['primary', 'secondary', 'danger'] as const) expect(buttonClasses(v)).not.toContain('ember');
    for (const t of ['info', 'success', 'error'] as const) expect(noticeClasses(t)).not.toContain('ember');
  });
});
