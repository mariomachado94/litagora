import { supabase } from '@/src/lib/supabase';
import { SeedBook } from '@/src/types/domain';

type ReaderCountRow = {
  external_id: unknown;
  reader_count: unknown;
};

function normalizeReaderCount(value: unknown) {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }

  if (typeof value === 'string') {
    const parsedValue = Number(value);
    return Number.isFinite(parsedValue) ? parsedValue : null;
  }

  return null;
}

export function formatReaderCount(readerCount: number) {
  if (readerCount < 1000) {
    return String(readerCount);
  }

  if (readerCount < 1000000) {
    return `${Math.floor(readerCount / 1000)}K+`;
  }

  return `${Math.floor(readerCount / 1000000)}M+`;
}

export async function loadCurrentReaderCounts(books: SeedBook[]) {
  if (!supabase || books.length === 0) {
    return new Map<string, number>();
  }

  const externalSource = books[0]?.external_source;
  const externalIds = Array.from(
    new Set(
      books
        .filter((book) => book.external_source === externalSource)
        .map((book) => book.external_id),
    ),
  );

  if (!externalSource || externalIds.length === 0) {
    return new Map<string, number>();
  }

  const { data, error } = await supabase.rpc('current_reader_counts_for_books', {
    p_external_ids: externalIds,
    p_external_source: externalSource,
  });

  if (error) {
    throw new Error(error.message);
  }

  return (data as ReaderCountRow[] | null ?? []).reduce((readerCounts, row) => {
    const readerCount = normalizeReaderCount(row.reader_count);

    if (typeof row.external_id === 'string' && readerCount !== null && readerCount > 0) {
      readerCounts.set(row.external_id, readerCount);
    }

    return readerCounts;
  }, new Map<string, number>());
}
