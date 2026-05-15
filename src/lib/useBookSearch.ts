import { useEffect, useState } from 'react';

import { MIN_BOOK_SEARCH_QUERY_LENGTH, searchOpenLibraryBooks } from '@/src/lib/bookSearch';
import { SeedBook } from '@/src/types/domain';

export function useBookSearch(query: string, enabled = true) {
  const [books, setBooks] = useState<SeedBook[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSearching, setIsSearching] = useState(false);

  useEffect(() => {
    const normalizedQuery = query.trim();

    if (!enabled || normalizedQuery.length < MIN_BOOK_SEARCH_QUERY_LENGTH) {
      setBooks([]);
      setErrorMessage(null);
      setIsSearching(false);
      return;
    }

    const abortController = new AbortController();
    let isCurrent = true;

    setBooks([]);
    setIsSearching(true);
    setErrorMessage(null);

    const timeoutId = setTimeout(() => {
      searchOpenLibraryBooks(normalizedQuery, abortController.signal)
        .then((nextBooks) => {
          if (isCurrent) {
            setBooks(nextBooks);
          }
        })
        .catch((error: unknown) => {
          if (abortController.signal.aborted || !isCurrent) {
            return;
          }

          setBooks([]);
          setErrorMessage(error instanceof Error ? error.message : 'Book search failed.');
        })
        .finally(() => {
          if (isCurrent) {
            setIsSearching(false);
          }
        });
    }, 450);

    return () => {
      isCurrent = false;
      clearTimeout(timeoutId);
      abortController.abort();
    };
  }, [enabled, query]);

  return { books, errorMessage, isSearching };
}
