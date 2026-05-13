import { Pressable, Text, View } from 'react-native';

import { styles } from '@/src/styles/appStyles';
import { Book } from '@/src/types/domain';

type ActiveBookCardProps = {
  activeBook: Book;
  onChangeActiveBook: () => void;
};

export function ActiveBookCard({ activeBook, onChangeActiveBook }: ActiveBookCardProps) {
  return (
    <View style={[styles.activeBookCard, styles.activeBookFilterCard]}>
      <View style={styles.bookCoverPlaceholder} />
      <View style={styles.activeBookFilterText}>
        <Text style={styles.cardLabel}>Now reading</Text>
        <Text style={styles.cardTitle}>{activeBook.title}</Text>
        <Text style={styles.cardMeta}>{activeBook.author ?? 'Unknown author'}</Text>
      </View>
      <Pressable onPress={onChangeActiveBook} style={styles.activeBookChangeButton}>
        <Text style={styles.activeBookChangeButtonText}>Change</Text>
      </Pressable>
    </View>
  );
}
