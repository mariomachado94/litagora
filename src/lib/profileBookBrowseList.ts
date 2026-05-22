import { ActiveBookStatus, Book, LibraryBook } from '@/src/types/domain';

type BuildProfileBookBrowseListInput = {
  activeBook: Book | null;
  activeBookStatus?: ActiveBookStatus | null;
  libraryBooks: LibraryBook[];
  userId: string;
};

function sortTopShelfBooks(libraryBooks: LibraryBook[]) {
  return libraryBooks
    .filter((libraryBook) => libraryBook.top_shelf_position !== null)
    .sort(
      (left, right) =>
        (left.top_shelf_position ?? Number.POSITIVE_INFINITY) -
        (right.top_shelf_position ?? Number.POSITIVE_INFINITY),
    );
}

function sortStandardBooks(libraryBooks: LibraryBook[]) {
  return libraryBooks
    .filter((libraryBook) => libraryBook.top_shelf_position === null)
    .sort((left, right) => Date.parse(left.created_at) - Date.parse(right.created_at));
}

export function buildProfileBookBrowseList({
  activeBook,
  activeBookStatus = null,
  libraryBooks,
  userId,
}: BuildProfileBookBrowseListInput) {
  const orderedLibraryBooks = [
    ...sortTopShelfBooks(libraryBooks),
    ...sortStandardBooks(libraryBooks),
  ];

  if (!activeBook) {
    return orderedLibraryBooks;
  }

  const matchingLibraryBook = orderedLibraryBooks.find(
    (libraryBook) => libraryBook.book_id === activeBook.id,
  );
  const activeLibraryBook =
    matchingLibraryBook ??
    ({
      user_id: userId,
      book_id: activeBook.id,
      is_read: activeBookStatus === 'finished',
      has_written_about: false,
      top_shelf_position: null,
      created_at: '',
      updated_at: '',
      books: activeBook,
    } satisfies LibraryBook);

  return [
    activeLibraryBook,
    ...orderedLibraryBooks.filter((libraryBook) => libraryBook.book_id !== activeBook.id),
  ];
}
