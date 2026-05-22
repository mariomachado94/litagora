import { Book } from '@/src/types/domain';

const OPEN_LIBRARY_BASE_URL = 'https://openlibrary.org';

export type OpenLibraryWorkDetails = {
  description: string | null;
  firstPublishDate: string | null;
  subjects: string[];
};

type OpenLibraryWorkResponse = {
  description?: unknown;
  first_publish_date?: unknown;
  subjects?: unknown;
};

const workDetailsCache = new Map<string, OpenLibraryWorkDetails>();

function normalizeDescription(description: unknown) {
  if (typeof description === 'string') {
    return description.trim() || null;
  }

  if (
    description &&
    typeof description === 'object' &&
    'value' in description &&
    typeof description.value === 'string'
  ) {
    return description.value.trim() || null;
  }

  return null;
}

function normalizeSubjects(subjects: unknown) {
  if (!Array.isArray(subjects)) {
    return [];
  }

  return subjects
    .filter((subject): subject is string => typeof subject === 'string')
    .slice(0, 6);
}

function workPathForBook(book: Book) {
  if (book.external_source !== 'open_library') {
    return null;
  }

  const normalizedExternalId = book.external_id.replace(/^\/+/, '');

  return normalizedExternalId.startsWith('works/') ? normalizedExternalId : null;
}

export async function loadOpenLibraryWorkDetails(book: Book) {
  const workPath = workPathForBook(book);

  if (!workPath) {
    return null;
  }

  const cachedDetails = workDetailsCache.get(workPath);

  if (cachedDetails) {
    return cachedDetails;
  }

  const response = await fetch(`${OPEN_LIBRARY_BASE_URL}/${workPath}.json`);

  if (!response.ok) {
    throw new Error('Open Library details are unavailable right now.');
  }

  const payload = (await response.json()) as OpenLibraryWorkResponse;
  const details: OpenLibraryWorkDetails = {
    description: normalizeDescription(payload.description),
    firstPublishDate:
      typeof payload.first_publish_date === 'string' ? payload.first_publish_date : null,
    subjects: normalizeSubjects(payload.subjects),
  };

  workDetailsCache.set(workPath, details);

  return details;
}
