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
import { TopBooksCard } from '@/src/components/TopBooksCard';
import {
  addTopBook,
  loadTopBooks,
  removeTopBook,
  updateLibraryBookState,
} from '@/src/lib/libraryBooks';
import { styles } from '@/src/styles/appStyles';
import { palette } from '@/src/theme/palette';
import { SeedBook, TopBook } from '@/src/types/domain';

type TopBooksManagerProps = {
  userId: string;
};

function TopBooksManager({ userId }: TopBooksManagerProps) {
  const [topBooks, setTopBooks] = useState<TopBook[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isAddingBook, setIsAddingBook] = useState(false);
  const [pendingBookId, setPendingBookId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const selectedExternalIds = useMemo(
    () =>
      new Set(
        topBooks
          .map((topBook) => topBook.books?.external_id)
          .filter((externalId): externalId is string => Boolean(externalId)),
      ),
    [topBooks],
  );

  useEffect(() => {
    let isMounted = true;

    async function loadBooks() {
      setIsLoading(true);
      setErrorMessage(null);

      const { topBooks: nextTopBooks, errorMessage: loadError } = await loadTopBooks(userId);

      if (!isMounted) {
        return;
      }

      if (loadError) {
        setErrorMessage(loadError);
      } else {
        setTopBooks(nextTopBooks);
      }

      setIsLoading(false);
    }

    loadBooks();

    return () => {
      isMounted = false;
    };
  }, [userId]);

  async function selectTopBook(seedBook: SeedBook, isRead: boolean) {
    setErrorMessage(null);

    const { topBook, errorMessage: addError } = await addTopBook({
      currentTopBooks: topBooks,
      isRead,
      seedBook,
      userId,
    });

    if (addError) {
      setErrorMessage(addError);
      return false;
    }

    if (topBook) {
      setTopBooks((currentTopBooks) => [...currentTopBooks, topBook]);
    }

    return true;
  }

  async function deleteTopBook(bookId: string) {
    setPendingBookId(bookId);
    setErrorMessage(null);

    const { topBooks: nextTopBooks, errorMessage: removeError } = await removeTopBook({
      bookId,
      currentTopBooks: topBooks,
      userId,
    });

    setPendingBookId(null);

    if (removeError) {
      setErrorMessage(removeError);
      return;
    }

    setTopBooks(nextTopBooks);
  }

  async function toggleTopBookState({
    isRead,
    topBook,
  }: {
    isRead: boolean;
    topBook: TopBook;
  }) {
    setPendingBookId(topBook.book_id);
    setErrorMessage(null);

    const { errorMessage: updateError } = await updateLibraryBookState({
      bookId: topBook.book_id,
      isRead,
      userId,
    });

    setPendingBookId(null);

    if (updateError) {
      setErrorMessage(updateError);
      return;
    }

    setTopBooks((currentTopBooks) =>
      currentTopBooks.map((currentTopBook) =>
        currentTopBook.book_id === topBook.book_id
          ? { ...currentTopBook, is_read: isRead }
          : currentTopBook,
      ),
    );
  }

  return (
    <View style={styles.content}>
      {isLoading ? (
        <View style={styles.centeredPanel}>
          <ActivityIndicator color={palette.accent} />
          <Text style={styles.mutedText}>Loading top books</Text>
        </View>
      ) : (
        <TopBooksCard showEmptySlotsWhenEmpty topBooks={topBooks} />
      )}

      <BookSearchAddSection
        canAddBooks={topBooks.length < 5}
        disabled={pendingBookId !== null}
        fullPlaceholder="Top books are full"
        selectedExternalIds={selectedExternalIds}
        onAddBook={selectTopBook}
        onPendingChange={setIsAddingBook}
        onSearchChange={() => setErrorMessage(null)}
      />

      {topBooks.length > 0 ? (
        <View style={styles.selectedTopBooksList}>
          {topBooks.map((topBook) => (
            <View key={topBook.book_id} style={styles.selectedTopBookRow}>
              <BookCover
                coverUrl={topBook.books?.cover_url}
                fallback={topBook.top_shelf_position}
                title={topBook.books?.title}
                variant="topList"
              />
              <View style={styles.bookOptionText}>
                <Text style={styles.bookTitle}>{topBook.books?.title}</Text>
                <Text style={styles.bookAuthor}>{topBook.books?.author ?? 'Unknown author'}</Text>
                <View style={styles.bookStateActions}>
                  <Pressable
                    disabled={pendingBookId !== null || isAddingBook}
                    onPress={() =>
                      toggleTopBookState({
                        topBook,
                        isRead: !topBook.is_read,
                      })
                    }
                    style={[
                      styles.bookStateToggle,
                      topBook.is_read && styles.bookStateToggleSelected,
                    ]}>
                    <Text
                      style={[
                        styles.bookStateToggleText,
                        topBook.is_read && styles.bookStateToggleTextSelected,
                      ]}>
                      Read
                    </Text>
                  </Pressable>
                </View>
              </View>
              <Pressable
                disabled={pendingBookId !== null || isAddingBook}
                onPress={() => deleteTopBook(topBook.book_id)}
                style={styles.activeBookChangeButton}>
                {pendingBookId === topBook.book_id ? (
                  <ActivityIndicator color={palette.accent} size="small" />
                ) : (
                  <Text style={styles.activeBookChangeButtonText}>Remove</Text>
                )}
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}

      {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}
    </View>
  );
}

type TopBooksEditScreenProps = {
  userId: string;
};

export function TopBooksEditScreen({ userId }: TopBooksEditScreenProps) {
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.shellBody}>
      <ScrollView
        automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        contentContainerStyle={styles.insetScrollContentWithTopSpacing}
        keyboardShouldPersistTaps="handled"
        style={styles.shellBody}>
        <TopBooksManager userId={userId} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

type TopBooksSetupScreenProps = {
  userId: string;
  onDone: () => void;
  onSignOut: () => void;
};

export function TopBooksSetupScreen({ userId, onDone, onSignOut }: TopBooksSetupScreenProps) {
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.shellBody}>
      <ScrollView
        automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        contentContainerStyle={styles.insetScrollContentWithTopSpacing}
        keyboardShouldPersistTaps="handled"
        style={styles.shellBody}>
        <Text style={styles.kicker}>Top books</Text>
        <Text style={styles.title}>Pick up to five favorites.</Text>
        <Text style={styles.body}>These help other readers get a quick sense of your taste.</Text>

        <TopBooksManager userId={userId} />

        <View style={styles.actions}>
          <Pressable onPress={onDone} style={styles.button}>
            <Text style={styles.buttonText}>Continue</Text>
          </Pressable>
          <Pressable onPress={onDone} style={styles.secondaryButton}>
            <Text style={styles.secondaryButtonText}>Skip for now</Text>
          </Pressable>
          <Pressable onPress={onSignOut} style={styles.linkButton}>
            <Text style={styles.linkButtonText}>Sign out</Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
