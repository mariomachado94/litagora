import { supabase } from '@/src/lib/supabase';
import { Book, LibraryBook, LibraryBookRow, SeedBook, TopBook } from '@/src/types/domain';

const libraryBooksSelect = `
  user_id,
  book_id,
  is_read,
  has_written_about,
  top_shelf_position,
  created_at,
  updated_at,
  books:book_id (
    id,
    external_source,
    external_id,
    title,
    author,
    cover_url
  )
`;

function normalizeLibraryBooks(rows: LibraryBookRow[] | null): LibraryBook[] {
  return (rows ?? [])
    .map((row) => ({
      ...row,
      books: Array.isArray(row.books) ? row.books[0] ?? null : row.books,
    }))
    .filter((libraryBook) => libraryBook.books !== null)
    .sort((left, right) => {
      const leftTopPosition = left.top_shelf_position ?? Number.POSITIVE_INFINITY;
      const rightTopPosition = right.top_shelf_position ?? Number.POSITIVE_INFINITY;

      if (leftTopPosition !== rightTopPosition) {
        return leftTopPosition - rightTopPosition;
      }

      return Date.parse(left.created_at) - Date.parse(right.created_at);
    });
}

function toTopBooks(libraryBooks: LibraryBook[]): TopBook[] {
  return libraryBooks
    .filter((libraryBook): libraryBook is TopBook => libraryBook.top_shelf_position !== null)
    .sort((left, right) => left.top_shelf_position - right.top_shelf_position);
}

async function upsertBook(seedBook: SeedBook) {
  if (!supabase) {
    return { book: null, errorMessage: null };
  }

  const { data: book, error: bookError } = await supabase
    .from('books')
    .upsert(seedBook, { onConflict: 'external_source,external_id' })
    .select('id, external_source, external_id, title, author, cover_url')
    .single();

  if (bookError) {
    return { book: null, errorMessage: bookError.message };
  }

  return { book: book as Book, errorMessage: null };
}

export async function loadLibraryBooks(userId: string) {
  if (!supabase) {
    return { libraryBooks: [], errorMessage: null };
  }

  const { data, error } = await supabase
    .from('user_library_books')
    .select(libraryBooksSelect)
    .eq('user_id', userId);

  if (error) {
    return { libraryBooks: [], errorMessage: error.message };
  }

  return {
    libraryBooks: normalizeLibraryBooks(data as LibraryBookRow[]),
    errorMessage: null,
  };
}

export async function loadTopBooks(userId: string) {
  const { libraryBooks, errorMessage } = await loadLibraryBooks(userId);

  return { topBooks: toTopBooks(libraryBooks), errorMessage };
}

export async function addTopBook({
  currentTopBooks,
  seedBook,
  userId,
}: {
  currentTopBooks: TopBook[];
  seedBook: SeedBook;
  userId: string;
}) {
  if (!supabase) {
    return { errorMessage: null };
  }

  if (currentTopBooks.length >= 5) {
    return { errorMessage: 'Top books are limited to 5.' };
  }

  const alreadySelected = currentTopBooks.some(
    (topBook) => topBook.books?.external_id === seedBook.external_id,
  );

  if (alreadySelected) {
    return { errorMessage: 'That book is already in your top books.' };
  }

  const { book, errorMessage: bookError } = await upsertBook(seedBook);

  if (bookError || !book) {
    return { errorMessage: bookError };
  }

  const nextPosition = currentTopBooks.length + 1;
  const { data, error: libraryBookError } = await supabase
    .from('user_library_books')
    .upsert(
      {
        user_id: userId,
        book_id: book.id,
        top_shelf_position: nextPosition,
      },
      { onConflict: 'user_id,book_id' },
    )
    .select(libraryBooksSelect)
    .single();

  if (libraryBookError) {
    return { errorMessage: libraryBookError.message };
  }

  const [topBook] = toTopBooks(normalizeLibraryBooks([data as LibraryBookRow]));

  return {
    errorMessage: null,
    topBook,
  };
}

export async function removeTopBook({
  bookId,
  currentTopBooks,
  userId,
}: {
  bookId: string;
  currentTopBooks: TopBook[];
  userId: string;
}) {
  if (!supabase) {
    return { errorMessage: null, topBooks: currentTopBooks };
  }

  const { libraryBooks, errorMessage: loadError } = await loadLibraryBooks(userId);

  if (loadError) {
    return { errorMessage: loadError, topBooks: currentTopBooks };
  }

  const standardBookCount = libraryBooks.filter(
    (libraryBook) => libraryBook.top_shelf_position === null,
  ).length;
  const topShelfRemoval =
    standardBookCount >= 10
      ? supabase.from('user_library_books').delete().eq('user_id', userId).eq('book_id', bookId)
      : supabase
          .from('user_library_books')
          .update({ top_shelf_position: null })
          .eq('user_id', userId)
          .eq('book_id', bookId);

  const { error: removeError } = await topShelfRemoval;

  if (removeError) {
    return { errorMessage: removeError.message, topBooks: currentTopBooks };
  }

  const nextTopBooks = currentTopBooks
    .filter((topBook) => topBook.book_id !== bookId)
    .map((topBook, index) => ({ ...topBook, top_shelf_position: index + 1 }));

  for (const topBook of nextTopBooks) {
    const { error: updateError } = await supabase
      .from('user_library_books')
      .update({ top_shelf_position: topBook.top_shelf_position })
      .eq('user_id', userId)
      .eq('book_id', topBook.book_id);

    if (updateError) {
      return { errorMessage: updateError.message, topBooks: currentTopBooks };
    }
  }

  return { errorMessage: null, topBooks: nextTopBooks };
}

export async function addLibraryBook({
  currentLibraryBooks,
  hasWrittenAbout,
  isRead,
  seedBook,
  userId,
}: {
  currentLibraryBooks: LibraryBook[];
  hasWrittenAbout: boolean;
  isRead: boolean;
  seedBook: SeedBook;
  userId: string;
}) {
  if (!supabase) {
    return { errorMessage: null };
  }

  const additionalBooks = currentLibraryBooks.filter(
    (libraryBook) => libraryBook.top_shelf_position === null,
  );

  if (additionalBooks.length >= 10) {
    return { errorMessage: 'Library books are limited to 10 beyond your top shelf.' };
  }

  const alreadySelected = currentLibraryBooks.some(
    (libraryBook) => libraryBook.books?.external_id === seedBook.external_id,
  );

  if (alreadySelected) {
    return { errorMessage: 'That book is already in your library.' };
  }

  const { book, errorMessage: bookError } = await upsertBook(seedBook);

  if (bookError || !book) {
    return { errorMessage: bookError };
  }

  const { data, error: libraryBookError } = await supabase
    .from('user_library_books')
    .insert({
      user_id: userId,
      book_id: book.id,
      is_read: isRead,
      has_written_about: hasWrittenAbout,
    })
    .select(libraryBooksSelect)
    .single();

  if (libraryBookError) {
    return { errorMessage: libraryBookError.message };
  }

  return {
    errorMessage: null,
    libraryBook: normalizeLibraryBooks([data as LibraryBookRow])[0],
  };
}

export async function removeLibraryBook({
  bookId,
  userId,
}: {
  bookId: string;
  userId: string;
}) {
  if (!supabase) {
    return { errorMessage: null };
  }

  const { error } = await supabase
    .from('user_library_books')
    .delete()
    .eq('user_id', userId)
    .eq('book_id', bookId)
    .is('top_shelf_position', null);

  return { errorMessage: error?.message ?? null };
}

export async function updateLibraryBookState({
  bookId,
  hasWrittenAbout,
  isRead,
  userId,
}: {
  bookId: string;
  hasWrittenAbout: boolean;
  isRead: boolean;
  userId: string;
}) {
  if (!supabase) {
    return { errorMessage: null };
  }

  const { error } = await supabase
    .from('user_library_books')
    .update({
      is_read: isRead,
      has_written_about: hasWrittenAbout,
    })
    .eq('user_id', userId)
    .eq('book_id', bookId);

  return { errorMessage: error?.message ?? null };
}
