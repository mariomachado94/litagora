import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { BookCover } from '@/src/components/BookCover';
import {
  loadOpenLibraryWorkDetails,
  type OpenLibraryWorkDetails,
} from '@/src/lib/openLibraryWorkDetails';
import { styles } from '@/src/styles/appStyles';
import { palette } from '@/src/theme/palette';
import { BookArticle, LibraryBook } from '@/src/types/domain';

type ProfileLibraryBookModalProps = {
  articlesByBookId: Map<string, BookArticle>;
  featuredBookLabel?: string;
  initialBookId: string;
  libraryBooks: LibraryBook[];
  libraryTitle: string;
  nowReadingBookId?: string | null;
  onClose: () => void;
  onOpenArticle?: (article: BookArticle) => void;
  visible: boolean;
};

export function ProfileLibraryBookModal({
  articlesByBookId,
  featuredBookLabel = 'Now reading',
  initialBookId,
  libraryBooks,
  libraryTitle,
  nowReadingBookId = null,
  onClose,
  onOpenArticle,
  visible,
}: ProfileLibraryBookModalProps) {
  const carouselRef = useRef<FlatList<LibraryBook> | null>(null);
  const loadSequenceRef = useRef(0);
  const { width } = useWindowDimensions();
  const modalWidth = Math.min(width - 32, 520);
  const slideWidth = modalWidth - 36;
  const initialIndex = Math.max(
    0,
    libraryBooks.findIndex((libraryBook) => libraryBook.book_id === initialBookId),
  );
  const [selectedIndex, setSelectedIndex] = useState(initialIndex);
  const selectedLibraryBook = libraryBooks[selectedIndex] ?? libraryBooks[0] ?? null;
  const selectedBook = selectedLibraryBook?.books ?? null;
  const selectedArticle = selectedLibraryBook
    ? articlesByBookId.get(selectedLibraryBook.book_id) ?? null
    : null;
  const [workDetails, setWorkDetails] = useState<OpenLibraryWorkDetails | null>(null);
  const [isLoadingWorkDetails, setIsLoadingWorkDetails] = useState(false);
  const [workDetailsError, setWorkDetailsError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) {
      return;
    }

    setSelectedIndex(initialIndex);
    requestAnimationFrame(() => {
      carouselRef.current?.scrollToIndex({
        animated: false,
        index: initialIndex,
      });
    });
  }, [initialBookId, initialIndex, visible]);

  useEffect(() => {
    if (!visible || !selectedBook) {
      setWorkDetails(null);
      setIsLoadingWorkDetails(false);
      setWorkDetailsError(null);
      return;
    }

    const loadSequence = loadSequenceRef.current + 1;
    loadSequenceRef.current = loadSequence;

    async function refreshWorkDetails() {
      if (!selectedBook) {
        return;
      }

      setWorkDetails(null);
      setIsLoadingWorkDetails(selectedBook.external_source === 'open_library');
      setWorkDetailsError(null);

      try {
        const nextDetails = await loadOpenLibraryWorkDetails(selectedBook);

        if (loadSequenceRef.current !== loadSequence) {
          return;
        }

        setWorkDetails(nextDetails);
      } catch (error) {
        if (loadSequenceRef.current !== loadSequence) {
          return;
        }

        setWorkDetailsError(error instanceof Error ? error.message : 'Book details are unavailable.');
      } finally {
        if (loadSequenceRef.current === loadSequence) {
          setIsLoadingWorkDetails(false);
        }
      }
    }

    refreshWorkDetails();

    return () => {
      loadSequenceRef.current += 1;
    };
  }, [selectedBook, visible]);

  function handleMomentumScrollEnd(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const nextIndex = Math.round(event.nativeEvent.contentOffset.x / slideWidth);
    const boundedIndex = Math.max(0, Math.min(nextIndex, libraryBooks.length - 1));

    setSelectedIndex(boundedIndex);
  }

  function openSelectedArticle() {
    if (!selectedArticle || !onOpenArticle) {
      return;
    }

    onClose();
    onOpenArticle(selectedArticle);
  }

  if (!selectedLibraryBook || !selectedBook) {
    return null;
  }

  const shelfLabel =
    selectedLibraryBook.book_id === nowReadingBookId
      ? featuredBookLabel
      : selectedLibraryBook.top_shelf_position !== null
      ? `Top Book Shelf #${selectedLibraryBook.top_shelf_position}`
      : 'Library';
  const readingStateLabel = selectedLibraryBook.is_read ? 'Read' : 'In progress';

  return (
    <Modal animationType="fade" onRequestClose={onClose} transparent visible={visible}>
      <View style={styles.modalOverlay}>
        <View style={[styles.libraryBookModal, { maxWidth: modalWidth }]}>
          <View style={styles.libraryBookModalHeader}>
            <View style={styles.libraryBookModalHeaderText}>
              <Text style={styles.cardLabel}>{libraryTitle}</Text>
              <Text style={styles.libraryBookModalCounter}>
                {selectedIndex + 1} of {libraryBooks.length}
              </Text>
            </View>
            <Pressable
              accessibilityLabel="Close book details"
              accessibilityRole="button"
              onPress={onClose}
              style={styles.libraryBookModalCloseButton}>
              <Text style={styles.libraryBookModalCloseButtonText}>X</Text>
            </Pressable>
          </View>

          <FlatList
            data={libraryBooks}
            decelerationRate="fast"
            getItemLayout={(_, index) => ({
              index,
              length: slideWidth,
              offset: slideWidth * index,
            })}
            horizontal
            initialScrollIndex={initialIndex}
            keyExtractor={(libraryBook) => libraryBook.book_id}
            onMomentumScrollEnd={handleMomentumScrollEnd}
            onScrollToIndexFailed={({ index }) => {
              requestAnimationFrame(() => {
                carouselRef.current?.scrollToOffset({
                  animated: false,
                  offset: slideWidth * index,
                });
              });
            }}
            pagingEnabled
            ref={carouselRef}
            renderItem={({ item }) => (
              <View style={[styles.libraryBookModalSlide, { width: slideWidth }]}>
                <BookCover
                  coverUrl={item.books?.cover_url}
                  fallback={item.top_shelf_position ?? null}
                  title={item.books?.title}
                  variant="detail"
                />
              </View>
            )}
            showsHorizontalScrollIndicator={false}
            snapToInterval={slideWidth}
            style={styles.libraryBookModalCarousel}
          />

          <ScrollView
            contentContainerStyle={styles.libraryBookModalBody}
            showsVerticalScrollIndicator={false}
            style={styles.libraryBookModalDetails}>
            <View style={styles.libraryBookModalTitleBlock}>
              <Text style={styles.libraryBookModalTitle}>{selectedBook.title}</Text>
              <Text style={styles.libraryBookModalAuthor}>
                {selectedBook.author ?? 'Unknown author'}
              </Text>
            </View>

            <View style={styles.libraryBookModalTags}>
              <Text style={styles.libraryBookModalTag}>{shelfLabel}</Text>
              <Text style={styles.libraryBookModalTag}>{readingStateLabel}</Text>
              {selectedLibraryBook.has_written_about || selectedArticle ? (
                <Text style={styles.libraryBookModalTag}>Article</Text>
              ) : null}
              {workDetails?.firstPublishDate ? (
                <Text style={styles.libraryBookModalTag}>
                  First published {workDetails.firstPublishDate}
                </Text>
              ) : null}
            </View>

            <View style={styles.libraryBookModalSummary}>
              <Text style={styles.cardLabel}>Summary</Text>
              {isLoadingWorkDetails ? (
                <View style={styles.libraryBookModalLoadingRow}>
                  <ActivityIndicator color={palette.accent} size="small" />
                  <Text style={styles.mutedText}>Loading Open Library details</Text>
                </View>
              ) : workDetails?.description ? (
                <Text style={styles.libraryBookModalSummaryText}>{workDetails.description}</Text>
              ) : (
                <Text style={styles.libraryBookModalSummaryMuted}>
                  No summary is available for this book.
                </Text>
              )}
              {workDetailsError ? <Text style={styles.errorText}>{workDetailsError}</Text> : null}
            </View>

            {workDetails?.subjects.length ? (
              <View style={styles.libraryBookModalSubjects}>
                {workDetails.subjects.map((subject) => (
                  <Text key={subject} numberOfLines={1} style={styles.libraryBookModalSubject}>
                    {subject}
                  </Text>
                ))}
              </View>
            ) : null}

            <View style={styles.libraryBookModalActions}>
              {selectedArticle && onOpenArticle ? (
                <Pressable onPress={openSelectedArticle} style={styles.button}>
                  <Text style={styles.buttonText}>Read article</Text>
                </Pressable>
              ) : null}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
