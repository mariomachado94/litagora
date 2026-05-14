import { Pressable, Text, View } from 'react-native';

import { styles } from '@/src/styles/appStyles';
import { TopBook } from '@/src/types/domain';

type TopBooksCardProps = {
  topBooks: TopBook[];
  onPress?: () => void;
};

export function TopBooksCard({ topBooks, onPress }: TopBooksCardProps) {
  const slots = Array.from({ length: 5 }, (_, index) => topBooks[index] ?? null);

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

      <View style={styles.topBookShelf}>
        {slots.map((topBook, index) => (
          <View
            key={topBook?.book_id ?? `empty-${index}`}
            style={[
              styles.topBookCoverPlaceholder,
              topBook ? styles.topBookCoverSelected : null,
            ]}>
            {topBook ? <Text style={styles.topBookCoverNumber}>{index + 1}</Text> : null}
          </View>
        ))}
      </View>

      {topBooks.length === 0 && onPress ? (
        <Text style={styles.emptyStateText}>Set your top books</Text>
      ) : null}
    </View>
  );
}
