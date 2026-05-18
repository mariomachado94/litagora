import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';

import { BookCover } from '@/src/components/BookCover';
import { TopBooksCard } from '@/src/components/TopBooksCard';
import { MIN_BOOK_SEARCH_QUERY_LENGTH } from '@/src/lib/bookSearch';
import {
  addTopBook,
  loadTopBooks,
  removeTopBook,
  updateLibraryBookState,
} from '@/src/lib/libraryBooks';
import { useBookSearch } from '@/src/lib/useBookSearch';
import { styles } from '@/src/styles/appStyles';
import { palette } from '@/src/theme/palette';
import { SeedBook, TopBook } from '@/src/types/domain';

type TopBooksManagerProps = {
  userId: string;
};

function TopBooksManager({ userId }: TopBooksManagerProps) {
  const [topBooks, setTopBooks] = useState<TopBook[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [pendingExternalId, setPendingExternalId] = useState<string | null>(null);
  const [pendingBookId, setPendingBookId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const normalizedSearchQuery = searchQuery.trim().toLowerCase();
  const selectedExternalIds = useMemo(
    () => new Set(topBooks.map((topBook) => topBook.books?.external_id).filter(Boolean)),
    [topBooks],
  );
  const {
    books: searchResults,
    errorMessage: searchErrorMessage,
    isSearching,
  } = useBookSearch(searchQuery, topBooks.length < 5);
  const visibleBooks = searchResults.filter((book) => !selectedExternalIds.has(book.external_id));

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

  async function selectTopBook(seedBook: SeedBook) {
    setPendingExternalId(seedBook.external_id);
    setErrorMessage(null);

    const { topBook, errorMessage: addError } = await addTopBook({
      currentTopBooks: topBooks,
      seedBook,
      userId,
    });

    setPendingExternalId(null);

    if (addError) {
      setErrorMessage(addError);
      return;
    }

    if (topBook) {
      setTopBooks((currentTopBooks) => [...currentTopBooks, topBook]);
      setSearchQuery('');
    }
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
    hasWrittenAbout,
    isRead,
    topBook,
  }: {
    hasWrittenAbout: boolean;
    isRead: boolean;
    topBook: TopBook;
  }) {
    setPendingBookId(topBook.book_id);
    setErrorMessage(null);

    const { errorMessage: updateError } = await updateLibraryBookState({
      bookId: topBook.book_id,
      hasWrittenAbout,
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
          ? { ...currentTopBook, has_written_about: hasWrittenAbout, is_read: isRead }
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

      <View style={styles.form}>
        <View style={styles.searchInputShell}>
          <TextInput
            autoCapitalize="words"
            editable={topBooks.length < 5}
            onChangeText={(value) => {
              setSearchQuery(value);
              setErrorMessage(null);
            }}
            placeholder={topBooks.length >= 5 ? 'Top books are full' : 'Search'}
            placeholderTextColor={palette.mutedInk}
            returnKeyType="search"
            style={[styles.input, styles.searchInput]}
            value={searchQuery}
          />
          {searchQuery ? (
            <Pressable
              accessibilityLabel="Clear search"
              hitSlop={8}
              onPress={() => {
                setSearchQuery('');
                setErrorMessage(null);
              }}
              style={styles.searchClearButton}>
              <Text style={styles.searchClearButtonText}>×</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {searchQuery.trim() && topBooks.length < 5 ? (
        <View style={styles.dropdown}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            nestedScrollEnabled
            style={styles.bookSearchResults}>
            {visibleBooks.map((book, index) => {
              const isSelecting = pendingExternalId === book.external_id;

              return (
                <Pressable
                  disabled={pendingExternalId !== null || pendingBookId !== null}
                  key={book.external_id}
                  onPress={() => selectTopBook(book)}
                  style={[
                    styles.dropdownOption,
                    index < visibleBooks.length - 1 && styles.dropdownOptionBorder,
                    (pendingExternalId !== null || pendingBookId !== null) && styles.disabled,
                  ]}>
                  <BookCover
                    coverUrl={book.cover_url}
                    title={book.title}
                    variant="searchResult"
                  />
                  <View style={styles.bookOptionText}>
                    <Text style={styles.bookTitle}>{book.title}</Text>
                    <Text style={styles.bookAuthor}>{book.author}</Text>
                  </View>
                  {isSelecting ? <ActivityIndicator color={palette.accent} size="small" /> : null}
                </Pressable>
              );
            })}
            {isSearching ? (
              <View style={styles.emptyDropdown}>
                <ActivityIndicator color={palette.accent} size="small" />
              </View>
            ) : null}
            {!isSearching && visibleBooks.length === 0 ? (
              <View style={styles.emptyDropdown}>
                <Text style={styles.emptyStateText}>
                  {normalizedSearchQuery.length < MIN_BOOK_SEARCH_QUERY_LENGTH
                    ? `Type at least ${MIN_BOOK_SEARCH_QUERY_LENGTH} characters.`
                    : searchErrorMessage ?? 'No Open Library books match that search.'}
                </Text>
              </View>
            ) : null}
          </ScrollView>
        </View>
      ) : null}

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
                    disabled={pendingBookId !== null || pendingExternalId !== null}
                    onPress={() =>
                      toggleTopBookState({
                        topBook,
                        isRead: !topBook.is_read,
                        hasWrittenAbout: topBook.has_written_about,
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
                  <Pressable
                    disabled={pendingBookId !== null || pendingExternalId !== null}
                    onPress={() =>
                      toggleTopBookState({
                        topBook,
                        isRead: topBook.is_read,
                        hasWrittenAbout: !topBook.has_written_about,
                      })
                    }
                    style={[
                      styles.bookStateToggle,
                      topBook.has_written_about && styles.bookStateToggleSelected,
                    ]}>
                    <Text
                      style={[
                        styles.bookStateToggleText,
                        topBook.has_written_about && styles.bookStateToggleTextSelected,
                      ]}>
                      Written
                    </Text>
                  </Pressable>
                </View>
              </View>
              <Pressable
                disabled={pendingBookId !== null || pendingExternalId !== null}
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
