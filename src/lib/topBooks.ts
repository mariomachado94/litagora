import { supabase } from '@/src/lib/supabase';
import { Book, SeedBook, TopBook, TopBookRow } from '@/src/types/domain';

const topBooksSelect = `
  user_id,
  book_id,
  note,
  position,
  books:book_id (
    id,
    external_source,
    external_id,
    title,
    author,
    cover_url
  )
`;

function normalizeTopBooks(rows: TopBookRow[] | null): TopBook[] {
  return (rows ?? [])
    .map((row) => ({
      ...row,
      books: Array.isArray(row.books) ? row.books[0] ?? null : row.books,
    }))
    .filter((topBook) => topBook.books !== null)
    .sort((left, right) => left.position - right.position);
}

export async function loadTopBooks(userId: string) {
  if (!supabase) {
    return { topBooks: [], errorMessage: null };
  }

  const { data, error } = await supabase
    .from('top_books')
    .select(topBooksSelect)
    .eq('user_id', userId)
    .order('position', { ascending: true });

  if (error) {
    return { topBooks: [], errorMessage: error.message };
  }

  return { topBooks: normalizeTopBooks(data as TopBookRow[]), errorMessage: null };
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

  const { data: book, error: bookError } = await supabase
    .from('books')
    .upsert(seedBook, { onConflict: 'external_source,external_id' })
    .select('id, external_source, external_id, title, author, cover_url')
    .single();

  if (bookError) {
    return { errorMessage: bookError.message };
  }

  const nextPosition = currentTopBooks.length + 1;
  const { error: topBookError } = await supabase.from('top_books').insert({
    user_id: userId,
    book_id: book.id,
    note: null,
    position: nextPosition,
  });

  if (topBookError) {
    return { errorMessage: topBookError.message };
  }

  return {
    errorMessage: null,
    topBook: {
      user_id: userId,
      book_id: book.id,
      note: null,
      position: nextPosition,
      books: book as Book,
    },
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

  const { error: deleteError } = await supabase
    .from('top_books')
    .delete()
    .eq('user_id', userId)
    .eq('book_id', bookId);

  if (deleteError) {
    return { errorMessage: deleteError.message, topBooks: currentTopBooks };
  }

  const nextTopBooks = currentTopBooks
    .filter((topBook) => topBook.book_id !== bookId)
    .map((topBook, index) => ({ ...topBook, position: index + 1 }));

  for (const topBook of nextTopBooks) {
    const { error: updateError } = await supabase
      .from('top_books')
      .update({ position: topBook.position })
      .eq('user_id', userId)
      .eq('book_id', topBook.book_id);

    if (updateError) {
      return { errorMessage: updateError.message, topBooks: currentTopBooks };
    }
  }

  return { errorMessage: null, topBooks: nextTopBooks };
}
