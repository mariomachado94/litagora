import { useEffect, useRef, useState } from 'react';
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

import { ActiveBookStatusPill } from '@/src/components/ActiveBookStatusPill';
import { BookCover } from '@/src/components/BookCover';
import { Screen } from '@/src/components/Screen';
import { activeBookStatuses, defaultActiveBookStatus } from '@/src/lib/activeBookStatus';
import { MIN_BOOK_SEARCH_QUERY_LENGTH } from '@/src/lib/bookSearch';
import { formatReaderCount, loadCurrentReaderCounts } from '@/src/lib/currentReaderCounts';
import { supabase } from '@/src/lib/supabase';
import { normalizeCompactText } from '@/src/lib/textNormalization';
import { useBookSearch } from '@/src/lib/useBookSearch';
import { styles } from '@/src/styles/appStyles';
import { palette } from '@/src/theme/palette';
import { ActiveBookProfile, ActiveBookStatus, Book, SeedBook } from '@/src/types/domain';

const activeBookNoteCharacterLimit = 160;

type ActiveBookPickerProps = {
  bodyText: string;
  kickerText?: string;
  titleText?: string;
  initialActiveBookProfile?: ActiveBookProfile & { books: Book };
  userId: string;
  cancelLabel?: string;
  onCancel: () => void;
  onContextInputFocus?: () => void;
  onContextInputLayout?: (layoutY: number) => void;
  onActiveBookSelected: (activeBookProfile: ActiveBookProfile) => void;
};

function ActiveBookPicker({
  bodyText,
  kickerText,
  titleText,
  initialActiveBookProfile,
  userId,
  cancelLabel = 'Cancel',
  onCancel,
  onContextInputFocus,
  onContextInputLayout,
  onActiveBookSelected,
}: ActiveBookPickerProps) {
  const [selectedBook, setSelectedBook] = useState<SeedBook | null>(
    initialActiveBookProfile?.books
      ? {
          external_source: initialActiveBookProfile.books.external_source,
          external_id: initialActiveBookProfile.books.external_id,
          title: initialActiveBookProfile.books.title,
          author: initialActiveBookProfile.books.author,
          cover_url: initialActiveBookProfile.books.cover_url,
        }
      : null,
  );
  const [isSaving, setIsSaving] = useState(false);
  const [shouldShowResults, setShouldShowResults] = useState(false);
  const [searchQuery, setSearchQuery] = useState(initialActiveBookProfile?.books.title ?? '');
  const [activeBookStatus, setActiveBookStatus] = useState<ActiveBookStatus>(
    initialActiveBookProfile?.active_book_status ?? defaultActiveBookStatus,
  );
  const [activeBookNote, setActiveBookNote] = useState(
    initialActiveBookProfile?.active_book_note ?? '',
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [readerCountsByExternalId, setReaderCountsByExternalId] = useState(new Map<string, number>());
  const normalizedSearchQuery = searchQuery.trim().toLowerCase();
  const {
    books: visibleBooks,
    errorMessage: searchErrorMessage,
    isSearching,
  } = useBookSearch(searchQuery, shouldShowResults);

  useEffect(() => {
    if (!shouldShowResults || visibleBooks.length === 0) {
      setReaderCountsByExternalId(new Map<string, number>());
      return;
    }

    let isCurrent = true;

    loadCurrentReaderCounts(visibleBooks)
      .then((readerCounts) => {
        if (isCurrent) {
          setReaderCountsByExternalId(readerCounts);
        }
      })
      .catch(() => {
        if (isCurrent) {
          setReaderCountsByExternalId(new Map<string, number>());
        }
      });

    return () => {
      isCurrent = false;
    };
  }, [shouldShowResults, visibleBooks]);

  function selectDraftBook(seedBook: SeedBook) {
    setSelectedBook(seedBook);
    setSearchQuery(seedBook.title);
    setShouldShowResults(false);
    setErrorMessage(null);
  }

  async function saveActiveBook() {
    if (!supabase) {
      return;
    }

    if (!selectedBook) {
      setErrorMessage('Choose a book first.');
      return;
    }

    setIsSaving(true);
    setErrorMessage(null);
    const normalizedNote = normalizeCompactText(activeBookNote);

    const { data: book, error: bookError } = await supabase
      .from('books')
      .upsert(selectedBook, { onConflict: 'external_source,external_id' })
      .select('id, external_source, external_id, title, author, cover_url')
      .single();

    if (bookError) {
      setIsSaving(false);
      setErrorMessage(bookError.message);
      return;
    }

    const { error: profileError } = await supabase.from('user_book_profiles').upsert(
      {
        user_id: userId,
        active_book_id: book.id,
        active_book_status: activeBookStatus,
        active_book_note: normalizedNote || null,
        active_book_updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' },
    );

    setIsSaving(false);

    if (profileError) {
      setErrorMessage(profileError.message);
      return;
    }

    onActiveBookSelected({
      active_book_id: book.id,
      active_book_status: activeBookStatus,
      active_book_note: normalizedNote || null,
      books: book as Book,
    });
  }

  return (
    <View style={styles.content}>
      {kickerText ? <Text style={styles.kicker}>{kickerText}</Text> : null}
      {titleText ? (
        <>
          <Text style={styles.title}>{titleText}</Text>
          <Text style={styles.body}>{bodyText}</Text>
        </>
      ) : (
        <Text style={styles.body}>{bodyText}</Text>
      )}

      <View style={styles.searchBox}>
        <View style={styles.searchInputShell}>
          <TextInput
            autoCapitalize="words"
            onChangeText={(value) => {
              setSearchQuery(value);
              setSelectedBook(null);
              setShouldShowResults(true);
              setErrorMessage(null);
            }}
            onFocus={() => setShouldShowResults(true)}
            placeholder="Search"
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
                setSelectedBook(null);
                setShouldShowResults(false);
                setErrorMessage(null);
              }}
              style={styles.searchClearButton}>
              <Text style={styles.searchClearButtonText}>×</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {shouldShowResults && searchQuery.trim() ? (
        <View style={styles.dropdown}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            nestedScrollEnabled
            style={styles.bookSearchResults}>
            {visibleBooks.map((book, index) => {
              const isSelected = selectedBook?.external_id === book.external_id;
              const readerCount = readerCountsByExternalId.get(book.external_id);

              return (
                <Pressable
                  disabled={isSaving}
                  key={book.external_id}
                  onPress={() => selectDraftBook(book)}
                  style={[
                    styles.dropdownOption,
                    index < visibleBooks.length - 1 && styles.dropdownOptionBorder,
                    isSaving && styles.disabled,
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
                  {readerCount ? (
                    <View style={styles.bookReaderCountBadge}>
                      <Text style={styles.bookReaderCountValue}>
                        {formatReaderCount(readerCount)}
                      </Text>
                      <Text style={styles.bookReaderCountLabel}>Readers</Text>
                    </View>
                  ) : null}
                  {isSelected ? (
                    <Text style={styles.activeBookChangeButtonText}>Selected</Text>
                  ) : null}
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

      {selectedBook ? (
        <View style={styles.selectedBookPreview}>
          <BookCover coverUrl={selectedBook.cover_url} title={selectedBook.title} variant="active" />
          <View style={styles.activeBookFilterText}>
            <Text style={styles.cardLabel}>Selected book</Text>
            <Text style={styles.cardTitle}>{selectedBook.title}</Text>
            <Text style={styles.cardMeta}>{selectedBook.author ?? 'Unknown author'}</Text>
          </View>
        </View>
      ) : null}

      <View style={styles.activeBookStatusSection}>
        <Text style={styles.cardLabel}>Reading status</Text>
        <View style={styles.activeBookStatusOptions}>
          {activeBookStatuses.map((statusOption) => {
            const isSelected = statusOption.value === activeBookStatus;

            return (
              <Pressable
                key={statusOption.value}
                onPress={() => setActiveBookStatus(statusOption.value)}
                style={[
                  styles.activeBookStatusOption,
                  isSelected && styles.activeBookStatusOptionSelected,
                ]}>
                <ActiveBookStatusPill status={statusOption.value} />
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.activeBookContextSection}>
        <Text style={styles.cardLabel}>Context</Text>
        <Text style={styles.activeBookContextDescription}>
          Tell others how or why you&apos;re reading the book.
        </Text>
      </View>

      <View
        onLayout={(event) => {
          onContextInputLayout?.(event.nativeEvent.layout.y);
        }}
        style={styles.characterCountInputShell}>
        <TextInput
          maxLength={activeBookNoteCharacterLimit}
          multiline
          onChangeText={(value) => {
            setActiveBookNote(value);
            setErrorMessage(null);
          }}
          onFocus={onContextInputFocus}
          placeholder="Rereading this for the second time. I just love it!"
          placeholderTextColor={palette.mutedInk}
          style={[styles.input, styles.activeBookNoteInput]}
          value={activeBookNote}
        />
        <View pointerEvents="none" style={styles.inputCharacterCountOverlay}>
          <Text style={styles.inputCharacterCountText}>
            {activeBookNoteCharacterLimit - activeBookNote.length}
          </Text>
        </View>
      </View>

      {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}

      <View style={styles.actions}>
        <Pressable
          disabled={isSaving || !selectedBook}
          onPress={saveActiveBook}
          style={[styles.button, (isSaving || !selectedBook) && styles.disabled]}>
          <View style={styles.buttonContent}>
            {isSaving ? <ActivityIndicator color="#ffffff" size="small" /> : null}
            <Text style={styles.buttonText}>Save</Text>
          </View>
        </Pressable>
        <Pressable disabled={isSaving} onPress={onCancel} style={styles.secondaryButton}>
          <Text style={styles.secondaryButtonText}>{cancelLabel}</Text>
        </Pressable>
      </View>
    </View>
  );
}

type ActiveBookSelectionScreenProps = {
  displayName: string;
  userId: string;
  onActiveBookSelected: (activeBookProfile: ActiveBookProfile) => void;
  onSignOut: () => void;
};

function useActiveBookContextScroll() {
  const scrollViewRef = useRef<ScrollView | null>(null);
  const contextInputLayoutYRef = useRef(0);
  const contextInputScrollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (contextInputScrollTimeoutRef.current) {
        clearTimeout(contextInputScrollTimeoutRef.current);
      }
    },
    [],
  );

  function scrollContextInputIntoView() {
    if (contextInputScrollTimeoutRef.current) {
      clearTimeout(contextInputScrollTimeoutRef.current);
    }

    contextInputScrollTimeoutRef.current = setTimeout(() => {
      scrollViewRef.current?.scrollTo({
        animated: true,
        y: Math.max(0, contextInputLayoutYRef.current - 140),
      });
      contextInputScrollTimeoutRef.current = null;
    }, 250);
  }

  return {
    onContextInputFocus: scrollContextInputIntoView,
    onContextInputLayout: (layoutY: number) => {
      contextInputLayoutYRef.current = layoutY;
    },
    scrollViewRef,
  };
}

export function ActiveBookSelectionScreen({
  displayName,
  userId,
  onActiveBookSelected,
  onSignOut,
}: ActiveBookSelectionScreenProps) {
  const { onContextInputFocus, onContextInputLayout, scrollViewRef } =
    useActiveBookContextScroll();

  return (
    <Screen style={styles.onboardingFlowContainer}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.shellBody}>
        <ScrollView
          automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
          contentContainerStyle={[
            styles.insetScrollContentWithTopSpacing,
            styles.activeBookKeyboardScrollContent,
          ]}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
          ref={scrollViewRef}
          style={styles.shellBody}>
          <ActiveBookPicker
            bodyText="This book controls who you discover."
            cancelLabel="Sign out"
            kickerText="Active Book"
            titleText={`Hi ${displayName}, what are you reading?`}
            userId={userId}
            onActiveBookSelected={onActiveBookSelected}
            onCancel={onSignOut}
            onContextInputFocus={onContextInputFocus}
            onContextInputLayout={onContextInputLayout}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

type ActiveBookChangeScreenProps = {
  activeBookProfile: ActiveBookProfile & { books: Book };
  userId: string;
  onCancel: () => void;
  onActiveBookSelected: (activeBookProfile: ActiveBookProfile) => void;
};

export function ActiveBookChangeScreen({
  activeBookProfile,
  userId,
  onCancel,
  onActiveBookSelected,
}: ActiveBookChangeScreenProps) {
  const { onContextInputFocus, onContextInputLayout, scrollViewRef } =
    useActiveBookContextScroll();

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.shellBody}>
      <ScrollView
        automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        contentContainerStyle={[
          styles.insetScrollContentWithTopSpacing,
          styles.activeBookKeyboardScrollContent,
        ]}
        keyboardDismissMode="interactive"
        keyboardShouldPersistTaps="handled"
        ref={scrollViewRef}
        style={styles.shellBody}>
        <ActiveBookPicker
          bodyText="This book will be used to find other readers in Discovery"
          initialActiveBookProfile={activeBookProfile}
          userId={userId}
          onActiveBookSelected={onActiveBookSelected}
          onCancel={onCancel}
          onContextInputFocus={onContextInputFocus}
          onContextInputLayout={onContextInputLayout}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
