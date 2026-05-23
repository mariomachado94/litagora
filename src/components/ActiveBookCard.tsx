import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, Text, View } from 'react-native';

import { ActiveBookStatusPill } from '@/src/components/ActiveBookStatusPill';
import { BookCover } from '@/src/components/BookCover';
import { styles } from '@/src/styles/appStyles';
import { palette } from '@/src/theme/palette';
import { ActiveBookStatus, Book } from '@/src/types/domain';

type ActiveBookCardProps = {
  activeBook: Book;
  activeBookNote: string | null;
  activeBookStatus: ActiveBookStatus | null;
  isCollapsed?: boolean;
  label?: string;
  onChangeActiveBook?: () => void;
  onToggleCollapsed?: () => void;
  onPressCover?: (activeBook: Book) => void;
  variant?: 'default' | 'discover';
};

export function ActiveBookCard({
  activeBook,
  activeBookNote,
  activeBookStatus,
  isCollapsed = false,
  label = 'Now reading',
  onChangeActiveBook,
  onToggleCollapsed,
  onPressCover,
  variant = 'default',
}: ActiveBookCardProps) {
  const cover = (
    <BookCover
      coverUrl={activeBook.cover_url}
      title={activeBook.title}
      variant={variant === 'discover' ? 'activeCompact' : 'active'}
    />
  );
  const isDiscoverVariant = variant === 'discover';
  const shouldCollapse = isDiscoverVariant && isCollapsed;
  const toggleLabel = shouldCollapse ? 'Expand' : 'Collapse';

  return (
    <View
      style={[
        styles.activeBookCard,
        isDiscoverVariant && styles.discoverActiveBookCard,
        shouldCollapse && styles.discoverActiveBookCardCollapsed,
      ]}>
      <View
        style={[
          styles.activeBookHeaderRow,
          shouldCollapse && styles.discoverActiveBookCollapsedHeaderRow,
        ]}>
        <Text style={styles.cardLabel}>{label}</Text>
        {onChangeActiveBook && !shouldCollapse ? (
          <Pressable onPress={onChangeActiveBook} style={styles.activeBookChangeButton}>
            <Text style={styles.activeBookChangeButtonText}>Edit</Text>
          </Pressable>
        ) : null}
      </View>

      {shouldCollapse ? (
        <Text numberOfLines={1} style={[styles.cardTitle, styles.discoverActiveBookCollapsedTitle]}>
          {activeBook.title}
        </Text>
      ) : (
        <>
          <View style={styles.activeBookFilterCard}>
            {onPressCover ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => onPressCover(activeBook)}
                style={styles.activeBookCoverPressable}>
                {cover}
              </Pressable>
            ) : (
              cover
            )}
            <View style={styles.activeBookFilterText}>
              <Text
                style={[
                  styles.cardTitle,
                  isDiscoverVariant && styles.discoverActiveBookTitle,
                ]}>
                {activeBook.title}
              </Text>
              <Text
                style={[
                  styles.cardMeta,
                  isDiscoverVariant && styles.discoverActiveBookMeta,
                ]}>
                {activeBook.author ?? 'Unknown author'}
              </Text>
              {activeBookStatus ? (
                <ActiveBookStatusPill
                  status={activeBookStatus}
                  variant={isDiscoverVariant ? 'compact' : 'default'}
                />
              ) : null}
            </View>
          </View>

          {activeBookNote ? (
            <View style={styles.activeBookNoteBox}>
              {isDiscoverVariant ? (
                <Text style={styles.activeBookNoteLabel}>Context:</Text>
              ) : null}
              <Text style={styles.activeBookNoteText}>{activeBookNote}</Text>
            </View>
          ) : null}
        </>
      )}

      {isDiscoverVariant && onToggleCollapsed ? (
        <View style={styles.discoverActiveBookCollapseRow}>
          <Pressable
            accessibilityLabel={`${toggleLabel} active book panel`}
            accessibilityRole="button"
            onPress={onToggleCollapsed}
            style={styles.discoverActiveBookCollapseButton}>
            <Ionicons
              color={palette.accentDark}
              name={shouldCollapse ? 'chevron-down' : 'chevron-up'}
              size={18}
            />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}
