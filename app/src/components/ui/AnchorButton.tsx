'use client';

import { buttonClasses, type ButtonVariant } from './styles';

/**
 * A link to a spot on the same page, styled as a button. It scrolls there and puts the keyboard
 * focus on the first control of that form or section, so the next keystroke goes where the eye goes.
 */
export function AnchorButton({
  href,
  children,
  variant = 'primary',
  className = '',
}: {
  href: string;
  children: React.ReactNode;
  variant?: ButtonVariant;
  className?: string;
}) {
  const handleClick = (e: React.MouseEvent) => {
    const target = document.querySelector(href);
    if (!target) return;
    e.preventDefault();
    const container = target.closest('form,section') ?? target;
    container.scrollIntoView({ block: 'start' });
    container.querySelector<HTMLElement>('input:not([type=hidden]),select,textarea,button')?.focus({ preventScroll: true });
  };
  return (
    <a href={href} onClick={handleClick} className={buttonClasses(variant, className)}>
      {children}
    </a>
  );
}
