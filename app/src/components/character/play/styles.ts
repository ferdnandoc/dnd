import { buttonClasses, compactInputClasses, compactSelectClasses } from '@/components/ui/styles';

/** Shared class recipes of the play view: dense rows, 44 px targets on touch screens. */
export const btn = buttonClasses('secondary', '', 'sm');
export const ghostBtn = buttonClasses('secondary', 'border-transparent bg-transparent text-mist hover:text-bone', 'sm');
export const input = compactInputClasses;
export const select = compactSelectClasses;
export const textInput = `${compactInputClasses} min-w-0`;
export const numInput = `${compactInputClasses} w-20`;
