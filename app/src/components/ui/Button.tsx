import { buttonClasses, type ButtonVariant } from './styles';

type Props = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  /** Disables the button and announces that work is in progress. Pass the busy label as children. */
  loading?: boolean;
};

export function Button({ variant = 'primary', loading = false, disabled, className = '', type = 'button', ...rest }: Props) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClasses(variant, className)}
      {...rest}
    />
  );
}
