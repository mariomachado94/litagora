import { Pressable, Text, View } from 'react-native';

import { BookCover } from '@/src/components/BookCover';
import { styles } from '@/src/styles/appStyles';
import { TopBook } from '@/src/types/domain';

type TopBooksCardProps = {
  showEmptySlotsWhenEmpty?: boolean;
  topBooks: TopBook[];
  onBookPress?: (topBook: TopBook) => void;
  onPress?: () => void;
};

export function TopBooksCard({
  onBookPress,
  showEmptySlotsWhenEmpty = false,
  topBooks,
  onPress,
}: TopBooksCardProps) {
  const shouldShowEmptySlots = topBooks.length === 0 && showEmptySlotsWhenEmpty;
  const slots = shouldShowEmptySlots
    ? Array.from({ length: 5 }, () => null)
    : topBooks;

  return (
    <View style={styles.topBooksCard}>
      <View style={styles.topBooksHeader}>
        <View style={styles.topBooksHeaderText}>
          <Text style={styles.cardLabel}>Top Book Shelf</Text>
        </View>
        {onPress ? (
          <Pressable onPress={onPress} style={styles.activeBookChangeButton}>
            <Text style={styles.activeBookChangeButtonText}>
              {topBooks.length > 0 ? 'Edit' : 'Set'}
            </Text>
          </Pressable>
        ) : null}
      </View>

      <View style={[styles.topBookShelf, !shouldShowEmptySlots && styles.topBookShelfCompact]}>
        {slots.map((topBook, index) => {
          const cover = (
            <BookCover
              coverUrl={topBook?.books?.cover_url}
              fallback={topBook ? index + 1 : null}
              title={topBook?.books?.title}
              variant="topShelf"
            />
          );

          return topBook && onBookPress ? (
            <Pressable
              accessibilityRole="button"
              key={topBook.book_id}
              onPress={() => onBookPress(topBook)}
              style={styles.bookCoverPressable}>
              {cover}
            </Pressable>
          ) : (
            <View key={topBook?.book_id ?? `empty-${index}`} style={styles.bookCoverPressable}>
              {cover}
            </View>
          );
        })}
      </View>

      {topBooks.length === 0 && onPress ? (
        <Text style={styles.emptyStateText}>Set your top books</Text>
      ) : null}
    </View>
  );
}
