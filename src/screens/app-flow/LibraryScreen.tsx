import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';

import { BookCover } from '@/src/components/BookCover';
import { BookSearchAddSection } from '@/src/components/BookSearchAddSection';
import { LibraryCard } from '@/src/components/LibraryCard';
import {
  addLibraryBook,
  loadLibraryBooks,
  removeLibraryBook,
  updateLibraryBookState,
} from '@/src/lib/libraryBooks';
import { styles } from '@/src/styles/appStyles';
import { palette } from '@/src/theme/palette';
import { LibraryBook, SeedBook } from '@/src/types/domain';

type LibraryEditScreenProps = {
  userId: string;
};

export function LibraryEditScreen({ userId }: LibraryEditScreenProps) {
  const [libraryBooks, setLibraryBooks] = useState<LibraryBook[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isAddingBook, setIsAddingBook] = useState(false);
  const [pendingBookId, setPendingBookId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const selectedExternalIds = useMemo(
    () =>
      new Set(
        libraryBooks
          .map((libraryBook) => libraryBook.books?.external_id)
          .filter((externalId): externalId is string => Boolean(externalId)),
      ),
    [libraryBooks],
  );
  const additionalBooks = libraryBooks.filter(
    (libraryBook) => libraryBook.top_shelf_position === null,
  );
  const canAddBooks = additionalBooks.length < 10;

  useEffect(() => {
    let isMounted = true;

    async function loadBooks() {
      setIsLoading(true);
      setErrorMessage(null);

      const { libraryBooks: nextLibraryBooks, errorMessage: loadError } =
        await loadLibraryBooks(userId);

      if (!isMounted) {
        return;
      }

      if (loadError) {
        setErrorMessage(loadError);
      } else {
        setLibraryBooks(nextLibraryBooks);
      }

      setIsLoading(false);
    }

    loadBooks();

    return () => {
      isMounted = false;
    };
  }, [userId]);

  async function selectLibraryBook(seedBook: SeedBook, isRead: boolean) {
    setErrorMessage(null);

    const { libraryBook, errorMessage: addError } = await addLibraryBook({
      currentLibraryBooks: libraryBooks,
      seedBook,
      userId,
      isRead,
    });

    if (addError) {
      setErrorMessage(addError);
      return false;
    }

    if (libraryBook) {
      setLibraryBooks((currentLibraryBooks) => [...currentLibraryBooks, libraryBook]);
    }

    return true;
  }

  async function deleteLibraryBook(bookId: string) {
    setPendingBookId(bookId);
    setErrorMessage(null);

    const { errorMessage: removeError } = await removeLibraryBook({ bookId, userId });

    setPendingBookId(null);

    if (removeError) {
      setErrorMessage(removeError);
      return;
    }

    setLibraryBooks((currentLibraryBooks) =>
      currentLibraryBooks.filter((libraryBook) => libraryBook.book_id !== bookId),
    );
  }

  async function toggleLibraryBookState({
    isRead,
    libraryBook,
  }: {
    isRead: boolean;
    libraryBook: LibraryBook;
  }) {
    setPendingBookId(libraryBook.book_id);
    setErrorMessage(null);

    const { errorMessage: updateError } = await updateLibraryBookState({
      bookId: libraryBook.book_id,
      isRead,
      userId,
    });

    setPendingBookId(null);

    if (updateError) {
      setErrorMessage(updateError);
      return;
    }

    setLibraryBooks((currentLibraryBooks) =>
      currentLibraryBooks.map((currentLibraryBook) =>
        currentLibraryBook.book_id === libraryBook.book_id
          ? { ...currentLibraryBook, is_read: isRead }
          : currentLibraryBook,
      ),
    );
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.shellBody}>
      <ScrollView
        automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        contentContainerStyle={styles.insetScrollContentWithTopSpacing}
        keyboardShouldPersistTaps="handled"
        style={styles.shellBody}>
        {isLoading ? (
          <View style={styles.centeredPanel}>
            <ActivityIndicator color={palette.accent} />
            <Text style={styles.mutedText}>Loading library</Text>
          </View>
        ) : (
          <LibraryCard libraryBooks={libraryBooks} />
        )}

        <BookSearchAddSection
          canAddBooks={canAddBooks}
          disabled={pendingBookId !== null}
          fullPlaceholder="Library is full"
          selectedExternalIds={selectedExternalIds}
          onAddBook={selectLibraryBook}
          onPendingChange={setIsAddingBook}
          onSearchChange={() => setErrorMessage(null)}
        />

        {libraryBooks.length > 0 ? (
          <View style={styles.selectedTopBooksList}>
            {libraryBooks.map((libraryBook) => (
              <View key={libraryBook.book_id} style={styles.selectedTopBookRow}>
                <BookCover
                  coverUrl={libraryBook.books?.cover_url}
                  fallback={libraryBook.top_shelf_position ?? null}
                  title={libraryBook.books?.title}
                  variant="topList"
                />
                <View style={styles.bookOptionText}>
                  <Text style={styles.bookTitle}>{libraryBook.books?.title}</Text>
                  <Text style={styles.bookAuthor}>
                    {libraryBook.books?.author ?? 'Unknown author'}
                  </Text>
                  <View style={styles.bookStateActions}>
                    <Pressable
                      disabled={pendingBookId !== null || isAddingBook}
                      onPress={() =>
                        toggleLibraryBookState({
                          libraryBook,
                          isRead: !libraryBook.is_read,
                        })
                      }
                      style={[
                        styles.bookStateToggle,
                        libraryBook.is_read && styles.bookStateToggleSelected,
                      ]}>
                      <Text
                        style={[
                          styles.bookStateToggleText,
                          libraryBook.is_read && styles.bookStateToggleTextSelected,
                        ]}>
                        Read
                      </Text>
                    </Pressable>
                  </View>
                </View>
                {libraryBook.top_shelf_position === null ? (
                  <Pressable
                    disabled={pendingBookId !== null || isAddingBook}
                    onPress={() => deleteLibraryBook(libraryBook.book_id)}
                    style={styles.activeBookChangeButton}>
                    {pendingBookId === libraryBook.book_id ? (
                      <ActivityIndicator color={palette.accent} size="small" />
                    ) : (
                      <Text style={styles.activeBookChangeButtonText}>Remove</Text>
                    )}
                  </Pressable>
                ) : (
                  <View style={styles.libraryTopShelfLabel}>
                    <Text style={styles.libraryTopShelfLabelText}>Top shelf</Text>
                  </View>
                )}
              </View>
            ))}
          </View>
        ) : null}

        {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
