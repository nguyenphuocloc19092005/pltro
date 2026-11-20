'use client';

import { Search, X } from 'lucide-react';
import Link from 'next/link';
import { UserMenu } from '@/components/auth/UserMenu';

interface SearchHeaderProps {
  keyword: string;
  onKeywordChange: (value: string) => void;
}

export function SearchHeader({ keyword, onKeywordChange }: SearchHeaderProps) {
  return (
    <header className="flex h-16 shrink-0 items-center gap-4 border-b border-line px-4 sm:px-6">
      <Link href="/tim-phong" className="text-xl font-bold tracking-tight text-brand">
        PLtro
      </Link>

      <label className="relative ml-2 flex max-w-xl flex-1 items-center">
        <span className="sr-only">Tìm theo khu vực, tên đường hoặc tên nhà trọ</span>
        <Search className="pointer-events-none absolute left-4 size-4 text-ink-faint" aria-hidden />
        <input
          type="search"
          value={keyword}
          onChange={(event) => onKeywordChange(event.target.value)}
          placeholder="Khu vực, tên đường, tên nhà trọ"
          className="h-11 w-full rounded-full border border-line bg-white pl-11 pr-10 text-sm outline-none transition-colors placeholder:text-ink-faint hover:border-ink-faint focus:border-ink"
        />
        {keyword !== '' && (
          <button
            type="button"
            onClick={() => onKeywordChange('')}
            className="absolute right-3 rounded-full p-1 text-ink-faint hover:bg-surface hover:text-ink"
            aria-label="Xóa từ khóa"
          >
            <X className="size-4" />
          </button>
        )}
      </label>

      <div className="ml-auto">
        <UserMenu />
      </div>
    </header>
  );
}
