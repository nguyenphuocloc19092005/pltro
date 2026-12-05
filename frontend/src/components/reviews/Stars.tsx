import { Star } from 'lucide-react';

interface StarsProps {
  /** 0 to 5, halves are rounded to the nearest whole star. */
  value: number;
  size?: 'sm' | 'md';
  className?: string;
}

/** Read-only star row; the numeric value is announced to screen readers. */
export function Stars({ value, size = 'sm', className = '' }: StarsProps) {
  const filled = Math.round(value);
  const iconSize = size === 'sm' ? 'size-3.5' : 'size-5';
  return (
    <span className={`inline-flex items-center gap-0.5 ${className}`} role="img" aria-label={`${value} trên 5 sao`}>
      {[1, 2, 3, 4, 5].map((index) => (
        <Star
          key={index}
          className={`${iconSize} ${index <= filled ? 'fill-amber text-amber' : 'fill-line text-line'}`}
          aria-hidden
        />
      ))}
    </span>
  );
}

interface StarInputProps {
  value: number;
  onChange: (value: number) => void;
  labels: Record<number, string>;
}

/** Radio group of 5 stars, keyboard accessible (arrow keys move between radios). */
export function StarInput({ value, onChange, labels }: StarInputProps) {
  return (
    <div>
      <div role="radiogroup" aria-label="Số sao" className="flex gap-1">
        {[1, 2, 3, 4, 5].map((star) => (
          <label key={star} className="cursor-pointer rounded-md p-0.5 focus-within:ring-2 focus-within:ring-brand">
            <input
              type="radio"
              name="rating"
              value={star}
              checked={value === star}
              onChange={() => onChange(star)}
              className="sr-only"
              aria-label={`${star} sao, ${labels[star]}`}
            />
            <Star className={`size-8 ${star <= value ? 'fill-amber text-amber' : 'fill-surface text-line'}`} aria-hidden />
          </label>
        ))}
      </div>
      <p className="mt-1 h-5 text-sm text-ink-soft">{value > 0 ? labels[value] : 'Chọn số sao'}</p>
    </div>
  );
}
