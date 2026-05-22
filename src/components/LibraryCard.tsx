import { Pressable, Text, View } from 'react-native';

import { BookCover } from '@/src/components/BookCover';
import { styles } from '@/src/styles/appStyles';
import { LibraryBook } from '@/src/types/domain';

type LibraryCardProps = {
  libraryBooks: LibraryBook[];
  onBookPress?: (libraryBook: LibraryBook) => void;
  onPress?: () => void;
};

function chunkBooks(books: LibraryBook[]) {
  const rows: LibraryBook[][] = [];

  for (let index = 0; index < books.length; index += 5) {
    rows.push(books.slice(index, index + 5));
  }

  return rows;
}

export function LibraryCard({ libraryBooks, onBookPress, onPress }: LibraryCardProps) {
  const topShelfBooks = libraryBooks
    .filter((libraryBook) => libraryBook.top_shelf_position !== null)
    .sort((left, right) => {
      const leftPosition = left.top_shelf_position ?? 0;
      const rightPosition = right.top_shelf_position ?? 0;

      return leftPosition - rightPosition;
    });
  const standardBooks = libraryBooks.filter((libraryBook) => libraryBook.top_shelf_position === null);
  const standardBookRows = chunkBooks(standardBooks);

  return (
    <View style={styles.libraryCard}>
      <View style={styles.topBooksHeader}>
        <View style={styles.topBooksHeaderText}>
          <Text style={styles.cardLabel}>Library</Text>
        </View>
        {onPress ? (
          <Pressable onPress={onPress} style={styles.activeBookChangeButton}>
            <Text style={styles.activeBookChangeButtonText}>
              {libraryBooks.length > 0 ? 'Edit' : 'Add'}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {topShelfBooks.length > 0 ? (
        <View style={styles.libraryTopShelfSection}>
          <View style={styles.libraryTopShelfRow}>
            {topShelfBooks.map((libraryBook, index) => {
              const cover = (
                <BookCover
                  coverUrl={libraryBook.books?.cover_url}
                  fallback={index + 1}
                  title={libraryBook.books?.title}
                  variant="topShelf"
                />
              );

              return onBookPress ? (
                <Pressable
                  accessibilityRole="button"
                  key={libraryBook.book_id}
                  onPress={() => onBookPress(libraryBook)}
                  style={styles.bookCoverPressable}>
                  {cover}
                </Pressable>
              ) : (
                <View key={libraryBook.book_id} style={styles.bookCoverPressable}>
                  {cover}
                </View>
              );
            })}
          </View>
          {standardBooks.length > 0 ? <View style={styles.libraryTopShelfDivider} /> : null}
        </View>
      ) : null}

      {standardBookRows.length > 0 ? (
        <View style={styles.libraryStandardRows}>
          {standardBookRows.map((row, rowIndex) => (
            <View key={`library-row-${rowIndex}`} style={styles.libraryStandardRow}>
              {row.map((libraryBook, index) => {
                const cover = (
                  <BookCover
                    coverUrl={libraryBook.books?.cover_url}
                    fallback={rowIndex * 5 + index + 1}
                    title={libraryBook.books?.title}
                    variant="topShelf"
                  />
                );

                return onBookPress ? (
                  <Pressable
                    accessibilityRole="button"
                    key={libraryBook.book_id}
                    onPress={() => onBookPress(libraryBook)}
                    style={styles.bookCoverPressable}>
                    {cover}
                  </Pressable>
                ) : (
                  <View key={libraryBook.book_id} style={styles.bookCoverPressable}>
                    {cover}
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      ) : null}

      {libraryBooks.length === 0 && onPress ? (
        <Text style={styles.emptyStateText}>Add books to your library</Text>
      ) : null}
    </View>
  );
}
