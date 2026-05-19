import { Pressable, Text, View } from 'react-native';

import { ActiveBookStatusPill } from '@/src/components/ActiveBookStatusPill';
import { BookCover } from '@/src/components/BookCover';
import { styles } from '@/src/styles/appStyles';
import { ActiveBookStatus, Book } from '@/src/types/domain';

type ActiveBookCardProps = {
  activeBook: Book;
  activeBookNote: string | null;
  activeBookStatus: ActiveBookStatus | null;
  label?: string;
  onChangeActiveBook?: () => void;
};

export function ActiveBookCard({
  activeBook,
  activeBookNote,
  activeBookStatus,
  label = 'Now reading',
  onChangeActiveBook,
}: ActiveBookCardProps) {
  return (
    <View style={styles.activeBookCard}>
      <View style={styles.activeBookHeaderRow}>
        <Text style={styles.cardLabel}>{label}</Text>
        {onChangeActiveBook ? (
          <Pressable onPress={onChangeActiveBook} style={styles.activeBookChangeButton}>
            <Text style={styles.activeBookChangeButtonText}>Edit</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.activeBookFilterCard}>
        <BookCover coverUrl={activeBook.cover_url} title={activeBook.title} variant="active" />
        <View style={styles.activeBookFilterText}>
          <Text style={styles.cardTitle}>{activeBook.title}</Text>
          <Text style={styles.cardMeta}>{activeBook.author ?? 'Unknown author'}</Text>
          {activeBookStatus ? <ActiveBookStatusPill status={activeBookStatus} /> : null}
        </View>
      </View>

      {activeBookNote ? (
        <View style={styles.activeBookNoteBox}>
          <Text style={styles.activeBookNoteText}>{activeBookNote}</Text>
        </View>
      ) : null}
    </View>
  );
}
