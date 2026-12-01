import { noticeClasses, type NoticeTone } from './styles';

/** Errors use role="alert" (announced at once); info and success use role="status". */
export function Notice({
  tone = 'info',
  className = '',
  children,
  ...rest
}: {
  tone?: NoticeTone;
  className?: string;
  children: React.ReactNode;
} & Omit<React.HTMLAttributes<HTMLDivElement>, 'role' | 'className' | 'children'>) {
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`${noticeClasses(tone)} ${className}`.trim()} {...rest}>
      {children}
    </div>
  );
}
