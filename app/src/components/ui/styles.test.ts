import { describe, expect, it } from 'vitest';
import {
  buttonClasses,
  compactInputClasses,
  fileInputClasses,
  inputClasses,
  noticeClasses,
  selectClasses,
} from '@/components/ui/styles';

describe('ui class recipes', () => {
  it('keeps a 44 px touch target and a variant color on every button', () => {
    expect(buttonClasses('primary')).toContain('min-h-11');
    expect(buttonClasses('primary')).toContain('bg-teal');
    expect(buttonClasses('danger')).toContain('bg-danger');
    expect(buttonClasses('secondary', 'w-full')).toMatch(/w-full$/);
  });
  it('keeps 44 px on touch for the small size, inputs, selects and the file picker', () => {
    expect(buttonClasses('secondary', '', 'sm')).toContain('min-h-11');
    expect(buttonClasses('secondary', '', 'sm')).toContain('md:min-h-9');
    expect(inputClasses).toContain('min-h-11');
    expect(selectClasses).toContain('select-chevron');
    expect(compactInputClasses).toContain('min-h-11');
    expect(fileInputClasses).toContain('file:min-h-11');
  });
  it('never uses ember (reserved for the game master layer) in shared components', () => {
    for (const v of ['primary', 'secondary', 'danger'] as const) expect(buttonClasses(v)).not.toContain('ember');
    for (const t of ['info', 'success', 'error'] as const) expect(noticeClasses(t)).not.toContain('ember');
  });
});
