const OPEN_LIBRARY_SEARCH_URL = 'https://openlibrary.org/search.json';
const OPEN_LIBRARY_COVER_URL = 'https://covers.openlibrary.org/b/id';
const OPEN_LIBRARY_SEARCH_FIELDS = ['key', 'title', 'author_name', 'cover_i'].join(',');
export const MIN_BOOK_SEARCH_QUERY_LENGTH = 3;

type OpenLibrarySearchDoc = {
  author_name?: unknown;
  cover_i?: unknown;
  key?: unknown;
  title?: unknown;
};

type OpenLibrarySearchResponse = {
  docs?: OpenLibrarySearchDoc[];
};

export type WaitlistBook = {
  external_source: 'open_library';
  external_id: string;
  title: string;
  author: string | null;
  cover_url: string | null;
};

const bookSearchCache = new Map<string, WaitlistBook[]>();

function normalizeWorkKey(key: unknown) {
  return typeof key === 'string' ? key.replace(/^\//, '') : null;
}

function normalizeAuthor(authorName: unknown) {
  if (!Array.isArray(authorName)) {
    return null;
  }

  const authors = authorName.filter((author): author is string => typeof author === 'string');

  return authors.length > 0 ? authors.slice(0, 3).join(', ') : null;
}

function normalizeCoverUrl(coverId: unknown) {
  return typeof coverId === 'number' ? `${OPEN_LIBRARY_COVER_URL}/${coverId}-M.jpg` : null;
}

function mapOpenLibraryDoc(doc: OpenLibrarySearchDoc): WaitlistBook | null {
  const externalId = normalizeWorkKey(doc.key);

  if (!externalId || typeof doc.title !== 'string') {
    return null;
  }

  return {
    external_source: 'open_library',
    external_id: externalId,
    title: doc.title,
    author: normalizeAuthor(doc.author_name),
    cover_url: normalizeCoverUrl(doc.cover_i),
  };
}

export async function searchOpenLibraryBooks(query: string, signal?: AbortSignal) {
  const normalizedQuery = query.trim();
  const cacheKey = normalizedQuery.toLowerCase();

  if (normalizedQuery.length < MIN_BOOK_SEARCH_QUERY_LENGTH) {
    return [];
  }

  const cachedBooks = bookSearchCache.get(cacheKey);

  if (cachedBooks) {
    return cachedBooks;
  }

  const params = new URLSearchParams({
    fields: OPEN_LIBRARY_SEARCH_FIELDS,
    limit: '8',
    q: normalizedQuery,
  });

  const response = await fetch(`${OPEN_LIBRARY_SEARCH_URL}?${params.toString()}`, { signal });

  if (!response.ok) {
    throw new Error('Book search is unavailable right now.');
  }

  const payload = (await response.json()) as OpenLibrarySearchResponse;
  const books = (payload.docs ?? [])
    .map(mapOpenLibraryDoc)
    .filter((book): book is WaitlistBook => book !== null);

  bookSearchCache.set(cacheKey, books);

  return books;
}
