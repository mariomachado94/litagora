import { FormEvent, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';

import {
  MIN_BOOK_SEARCH_QUERY_LENGTH,
  WaitlistBook,
  searchOpenLibraryBooks,
} from './bookSearch';
import { PRODUCT_NAME } from './config';
import { LaunchRegion, countryOptions } from './countryOptions';
import { isSupabaseConfigured, supabase } from './supabase';
import './styles.css';

type PhoneType = 'iphone' | 'android' | '';

type ReadingPattern = 'occasional' | 'burst' | 'steady' | 'daily' | 'multiple_books' | '';

type TestingInterest = 'very_interested' | 'somewhat_interested' | 'just_curious' | '';

type ReadingExperienceGap =
  | 'isolating'
  | 'display_reading_life'
  | 'accountability_motivation'
  | 'same_book_conversation'
  | 'other'
  | '';

type SubmissionState = 'idle' | 'submitting' | 'success' | 'duplicate' | 'error';

type FieldErrors = Partial<
  Record<
    | 'fullName'
    | 'email'
    | 'launchRegion'
    | 'testingInterest'
    | 'phoneType'
    | 'selectedBook'
    | 'readingPattern'
    | 'readingExperienceGap',
    string
  >
>;

const readingPatternOptions: Array<{ label: string; value: Exclude<ReadingPattern, ''> }> = [
  { label: 'Occasional reader', value: 'occasional' },
  { label: 'Burst reader', value: 'burst' },
  { label: 'Steady reader', value: 'steady' },
  { label: 'Daily reader', value: 'daily' },
  { label: 'Multiple-books-at-once reader', value: 'multiple_books' },
];

const testingInterestOptions: Array<{ label: string; value: Exclude<TestingInterest, ''> }> = [
  { label: 'Very interested', value: 'very_interested' },
  { label: 'Somewhat interested', value: 'somewhat_interested' },
  { label: 'Just curious', value: 'just_curious' },
];

const readingExperienceGapOptions: Array<{
  label: string;
  value: Exclude<ReadingExperienceGap, ''>;
}> = [
  { label: 'Reading feels isolating', value: 'isolating' },
  { label: 'I want a place to display my reading life', value: 'display_reading_life' },
  { label: 'I want more accountability/motivation', value: 'accountability_motivation' },
  {
    label: 'I want to talk to people who read the books I do',
    value: 'same_book_conversation',
  },
  { label: 'Other', value: 'other' },
];

function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function App() {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [launchRegion, setLaunchRegion] = useState<LaunchRegion>('');
  const [testingInterest, setTestingInterest] = useState<TestingInterest>('');
  const [phoneType, setPhoneType] = useState<PhoneType>('');
  const [bookSearchQuery, setBookSearchQuery] = useState('');
  const [bookSearchResults, setBookSearchResults] = useState<WaitlistBook[]>([]);
  const [selectedBook, setSelectedBook] = useState<WaitlistBook | null>(null);
  const [isBookSearching, setIsBookSearching] = useState(false);
  const [bookSearchErrorMessage, setBookSearchErrorMessage] = useState<string | null>(null);
  const [readingPattern, setReadingPattern] = useState<ReadingPattern>('');
  const [readingHabitsNotes, setReadingHabitsNotes] = useState('');
  const [readingExperienceGap, setReadingExperienceGap] = useState<ReadingExperienceGap>('');
  const [readingExperienceGapOtherNotes, setReadingExperienceGapOtherNotes] = useState('');
  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState<SubmissionState>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const normalizedEmail = useMemo(() => normalizeEmail(email), [email]);
  const isSubmitting = status === 'submitting';

  useEffect(() => {
    const normalizedQuery = bookSearchQuery.trim();

    if (selectedBook && normalizedQuery === selectedBook.title) {
      setBookSearchResults([]);
      setBookSearchErrorMessage(null);
      setIsBookSearching(false);
      return;
    }

    if (normalizedQuery.length < MIN_BOOK_SEARCH_QUERY_LENGTH) {
      setBookSearchResults([]);
      setBookSearchErrorMessage(null);
      setIsBookSearching(false);
      return;
    }

    const abortController = new AbortController();
    let isCurrent = true;

    setBookSearchResults([]);
    setBookSearchErrorMessage(null);
    setIsBookSearching(true);

    const timeoutId = window.setTimeout(() => {
      searchOpenLibraryBooks(normalizedQuery, abortController.signal)
        .then((books) => {
          if (isCurrent) {
            setBookSearchResults(books);
          }
        })
        .catch((error: unknown) => {
          if (abortController.signal.aborted || !isCurrent) {
            return;
          }

          setBookSearchResults([]);
          setBookSearchErrorMessage(
            error instanceof Error ? error.message : 'Book search failed.',
          );
        })
        .finally(() => {
          if (isCurrent) {
            setIsBookSearching(false);
          }
        });
    }, 450);

    return () => {
      isCurrent = false;
      window.clearTimeout(timeoutId);
      abortController.abort();
    };
  }, [bookSearchQuery, selectedBook]);

  async function submitWaitlist(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const nextFieldErrors: FieldErrors = {};

    if (!fullName.trim()) {
      nextFieldErrors.fullName = 'Enter your name.';
    }

    if (!isValidEmail(normalizedEmail)) {
      nextFieldErrors.email = 'Enter a valid email address.';
    }

    if (!launchRegion) {
      nextFieldErrors.launchRegion = 'Choose where you are reading from.';
    }

    if (!testingInterest) {
      nextFieldErrors.testingInterest = 'Choose how interested you are in testing.';
    }

    if (!phoneType) {
      nextFieldErrors.phoneType = 'Choose iPhone or Android.';
    }

    if (!selectedBook) {
      nextFieldErrors.selectedBook = 'Choose a book from the search results.';
    }

    if (!readingPattern) {
      nextFieldErrors.readingPattern = 'Choose the kind of reader you are.';
    }

    if (!readingExperienceGap) {
      nextFieldErrors.readingExperienceGap = 'Choose what feels missing from reading now.';
    }

    setFieldErrors(nextFieldErrors);

    if (Object.keys(nextFieldErrors).length > 0) {
      setStatus('idle');
      setErrorMessage('Complete the highlighted required fields.');
      return;
    }

    const bookToSubmit = selectedBook;

    if (!bookToSubmit) {
      return;
    }

    if (!supabase) {
      setStatus('error');
      setErrorMessage('Waitlist signup is not configured yet.');
      return;
    }

    setStatus('submitting');

    const { error } = await supabase.from('launch_waitlist').insert({
      full_name: fullName.trim(),
      email: normalizedEmail,
      launch_region: launchRegion,
      phone_type: phoneType,
      planned_book_external_source: bookToSubmit.external_source,
      planned_book_external_id: bookToSubmit.external_id,
      planned_book_title: bookToSubmit.title,
      planned_book_author: bookToSubmit.author,
      reading_pattern: readingPattern,
      reading_habits_notes: readingHabitsNotes.trim() || null,
      testing_interest: testingInterest,
      reading_experience_gap: readingExperienceGap,
      reading_experience_gap_other_notes:
        readingExperienceGap === 'other'
          ? readingExperienceGapOtherNotes.trim() || null
          : null,
      notes: notes.trim() || null,
      source: 'landing',
      marketing_consent_at: new Date().toISOString(),
    });

    if (!error) {
      setStatus('success');
      return;
    }

    if (error.code === '23505') {
      setStatus('duplicate');
      return;
    }

    setStatus('error');
    setErrorMessage(error.message);
  }

  return (
    <main>
      <section className="hero">
        <div className="hero__copy">
          <p className="hero__brand">{PRODUCT_NAME}</p>
          <h1>Why Read Alone? Read Together.</h1>
          <p className="lede">
            Match with people reading the same book as you.
          </p>
          <a className="hero__cta" href="#early-access">
            Apply for early access
          </a>
        </div>

        <div className="phone-stack" aria-label={`${PRODUCT_NAME} app preview`}>
          <div className="phone phone--screenshot phone--back">
            <div className="phone__bar" />
            <img alt={`${PRODUCT_NAME} chat screen`} src="/screenshots/chat.png" />
          </div>
          <div className="phone phone--screenshot phone--front">
            <div className="phone__bar" />
            <img
              alt={`${PRODUCT_NAME} discovery screen showing readers on the same book`}
              src="/screenshots/discovery-page.png"
            />
          </div>
        </div>
      </section>

      <section className="screenshots" aria-labelledby="screenshots-title">
        <div>
          <p className="eyebrow">Product preview</p>
          <h2 id="screenshots-title">Make connections.</h2>
        </div>
        <div className="screenshot-grid">
          <article>
            <img
              alt={`${PRODUCT_NAME} discover screen`}
              className="screenshot-image"
              src="/screenshots/discovery-page.png"
            />
            <h3>Discover</h3>
            <p>Find others reading the same book, nearby or global.</p>
          </article>
          <article>
            <img
              alt={`${PRODUCT_NAME} request screen`}
              className="screenshot-image"
              src="/screenshots/request.png"
            />
            <h3>Request</h3>
            <p>Send a connection request with an optional first message.</p>
          </article>
          <article>
            <img
              alt={`${PRODUCT_NAME} chat screen`}
              className="screenshot-image"
              src="/screenshots/chat.png"
            />
            <h3>Chat</h3>
            <p>Connect on the book you're both reading</p>
          </article>
        </div>
        <h2 className="screenshots__subheading">Showcase your taste.</h2>
        <div className="screenshot-grid screenshot-grid--secondary">
          <article>
            <img
              alt={`${PRODUCT_NAME} library screen`}
              className="screenshot-image"
              src="/screenshots/library.png"
            />
            <h3>Build your library</h3>
            <p>Create a profile around the books that shape your reading life.</p>
          </article>
          <article>
            <img
              alt={`${PRODUCT_NAME} top book shelf screen`}
              className="screenshot-image"
              src="/screenshots/top-books.png"
            />
            <h3>Set your top book shelf</h3>
            <p>Decide which books others will see in the Discover page.</p>
          </article>
          <article>
            <img
              alt={`${PRODUCT_NAME} article screen`}
              className="screenshot-image"
              src="/screenshots/article-page.png"
            />
            <h3>Showcase book articles</h3>
            <p>Share longer reflections that give other readers something real to connect with.</p>
          </article>
        </div>
      </section>

      <section className="signup" id="early-access">
        <div className="signup__intro">
          <p className="eyebrow">Beta testing</p>
          <h2>Apply for early access.</h2>
          <p>
            Share your phone and the book you'd want to try with {PRODUCT_NAME}. We will
            use this to curate early groups of compatible testers.
          </p>
        </div>

        <form
          className="form"
          noValidate
          onKeyDown={(event) => {
            if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
              event.preventDefault();
            }
          }}
          onSubmit={submitWaitlist}>
          <label>
            Full name
            <input
              autoComplete="name"
              name="fullName"
              onChange={(event) => {
                setFullName(event.target.value);
                setFieldErrors((current) => ({ ...current, fullName: undefined }));
                setStatus('idle');
                setErrorMessage(null);
              }}
              placeholder="Jane Reader"
              type="text"
              value={fullName}
            />
            {fieldErrors.fullName ? <span className="field-error">{fieldErrors.fullName}</span> : null}
          </label>

          <label>
            Email
            <input
              autoComplete="email"
              inputMode="email"
              name="email"
              onChange={(event) => {
                setEmail(event.target.value);
                setFieldErrors((current) => ({ ...current, email: undefined }));
                setStatus('idle');
                setErrorMessage(null);
              }}
              placeholder="you@example.com"
              type="email"
              value={email}
            />
            {fieldErrors.email ? <span className="field-error">{fieldErrors.email}</span> : null}
          </label>

          <label>
            Where are you reading from?
            <select
              autoComplete="country-name"
              name="launchRegion"
              onChange={(event) => {
                setLaunchRegion(event.target.value as LaunchRegion);
                setFieldErrors((current) => ({ ...current, launchRegion: undefined }));
                setStatus('idle');
                setErrorMessage(null);
              }}
              value={launchRegion}>
              <option value="">Choose a country</option>
              {countryOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            {fieldErrors.launchRegion ? (
              <span className="field-error">{fieldErrors.launchRegion}</span>
            ) : null}
          </label>

          <fieldset>
            <legend>How interested would you be in actively testing Litagora and sharing feedback?</legend>
            <div className="segmented segmented--full">
              {testingInterestOptions.map((option) => (
                <label key={option.value}>
                  <input
                    checked={testingInterest === option.value}
                    name="testingInterest"
                    onChange={() => {
                      setTestingInterest(option.value);
                      setFieldErrors((current) => ({ ...current, testingInterest: undefined }));
                      setStatus('idle');
                      setErrorMessage(null);
                    }}
                    type="radio"
                    value={option.value}
                  />
                  {option.label}
                </label>
              ))}
            </div>
            {fieldErrors.testingInterest ? (
              <span className="field-error">{fieldErrors.testingInterest}</span>
            ) : null}
          </fieldset>

          <fieldset>
            <legend>Phone type</legend>
            <div className="segmented">
              <label>
                <input
                  checked={phoneType === 'iphone'}
                  name="phoneType"
                  onChange={() => {
                    setPhoneType('iphone');
                    setFieldErrors((current) => ({ ...current, phoneType: undefined }));
                  }}
                  type="radio"
                  value="iphone"
                />
                iPhone
              </label>
              <label>
                <input
                  checked={phoneType === 'android'}
                  name="phoneType"
                  onChange={() => {
                    setPhoneType('android');
                    setFieldErrors((current) => ({ ...current, phoneType: undefined }));
                  }}
                  type="radio"
                  value="android"
                />
                Android
              </label>
            </div>
            {fieldErrors.phoneType ? <span className="field-error">{fieldErrors.phoneType}</span> : null}
          </fieldset>

          <div className="form-field">
            <label htmlFor="plannedBookSearch">
              First book you would want to match others with on Litagora
            </label>
            <div className="book-search-input-wrap">
              <input
                autoComplete="off"
                id="plannedBookSearch"
                name="plannedBookSearch"
                onChange={(event) => {
                  setBookSearchQuery(event.target.value);
                  setSelectedBook(null);
                  setFieldErrors((current) => ({ ...current, selectedBook: undefined }));
                  setStatus('idle');
                  setErrorMessage(null);
                }}
                placeholder="Search by title or author"
                type="text"
                value={bookSearchQuery}
              />
              {isBookSearching ? <span aria-label="Searching books" className="book-search-spinner" /> : null}
            </div>
            {selectedBook ? (
              <p className="selected-book">
                Selected: <strong>{selectedBook.title}</strong>
                {selectedBook.author ? ` by ${selectedBook.author}` : ''}
              </p>
            ) : null}
            {bookSearchErrorMessage ? (
              <p className="book-search-status book-search-status--error">
                {bookSearchErrorMessage}
              </p>
            ) : null}
            {!selectedBook && bookSearchResults.length > 0 ? (
              <div className="book-search-results">
                {bookSearchResults.map((book) => (
                  <button
                    className="book-search-result"
                    key={`${book.external_source}:${book.external_id}`}
                    onClick={() => {
                      setSelectedBook(book);
                      setBookSearchQuery(book.title);
                      setBookSearchResults([]);
                      setBookSearchErrorMessage(null);
                      setFieldErrors((current) => ({ ...current, selectedBook: undefined }));
                      setStatus('idle');
                      setErrorMessage(null);
                    }}
                    type="button">
                    {book.cover_url ? (
                      <img alt="" className="book-search-cover" src={book.cover_url} />
                    ) : (
                      <span className="book-search-cover book-search-cover--empty" />
                    )}
                    <span className="book-search-copy">
                      <span>{book.title}</span>
                      {book.author ? <small>{book.author}</small> : null}
                    </span>
                  </button>
                ))}
              </div>
            ) : null}
            {!selectedBook &&
            !isBookSearching &&
            bookSearchQuery.trim().length >= MIN_BOOK_SEARCH_QUERY_LENGTH &&
            bookSearchResults.length === 0 &&
            !bookSearchErrorMessage ? (
              <p className="book-search-status">No Open Library books match that search.</p>
            ) : null}
            {fieldErrors.selectedBook ? (
              <span className="field-error">{fieldErrors.selectedBook}</span>
            ) : null}
          </div>

          <fieldset>
            <legend>What kind of reader are you?</legend>
            <div className="segmented segmented--reader-pattern">
              {readingPatternOptions.map((option) => (
                <label key={option.value}>
                  <input
                    checked={readingPattern === option.value}
                    name="readingPattern"
                    onChange={() => {
                      setReadingPattern(option.value);
                      setFieldErrors((current) => ({ ...current, readingPattern: undefined }));
                      setStatus('idle');
                      setErrorMessage(null);
                    }}
                    type="radio"
                    value={option.value}
                  />
                  {option.label}
                </label>
              ))}
            </div>
            {fieldErrors.readingPattern ? (
              <span className="field-error">{fieldErrors.readingPattern}</span>
            ) : null}
          </fieldset>

          <label>
            Tell us more about your reading habits <span>optional</span>
            <textarea
              name="readingHabitsNotes"
              onChange={(event) => setReadingHabitsNotes(event.target.value)}
              placeholder="How often do you find yourself reading, or when do you like reading most?"
              rows={3}
              value={readingHabitsNotes}
            />
          </label>

          <fieldset>
            <legend>What do you feel is missing from your current reading experience?</legend>
            <div className="segmented segmented--full">
              {readingExperienceGapOptions.map((option) => (
                <label key={option.value}>
                  <input
                    checked={readingExperienceGap === option.value}
                    name="readingExperienceGap"
                    onChange={() => {
                      setReadingExperienceGap(option.value);
                      setFieldErrors((current) => ({
                        ...current,
                        readingExperienceGap: undefined,
                      }));
                      setStatus('idle');
                      setErrorMessage(null);
                    }}
                    type="radio"
                    value={option.value}
                  />
                  {option.label}
                </label>
              ))}
            </div>
            {fieldErrors.readingExperienceGap ? (
              <span className="field-error">{fieldErrors.readingExperienceGap}</span>
            ) : null}
          </fieldset>

          {readingExperienceGap === 'other' ? (
            <label>
              Would you like to say more? <span>optional</span>
              <textarea
                name="readingExperienceGapOtherNotes"
                onChange={(event) => setReadingExperienceGapOtherNotes(event.target.value)}
                placeholder="Tell us what feels missing."
                rows={3}
                value={readingExperienceGapOtherNotes}
              />
            </label>
          ) : null}

          <label>
            What do you think of Litagora? <span>optional</span>
            <textarea
              name="notes"
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Tell us what feels unclear, useful, exciting, or missing from the app."
              rows={4}
              value={notes}
            />
          </label>

          {errorMessage ? <p className="form-message form-message--error">{errorMessage}</p> : null}
          {status === 'success' ? (
            <p className="form-message form-message--success">
              You are on the early access list. We may email again to confirm your book before beta
              invites go out.
            </p>
          ) : null}
          {status === 'duplicate' ? (
            <p className="form-message form-message--success">
              You are already on the list. We will reach out when early access opens.
            </p>
          ) : null}

          <p className="form-disclosure">
            By joining, you agree to receive emails about early access and launch updates.
          </p>

          <button disabled={isSubmitting} type="submit">
            {isSubmitting ? 'Joining...' : 'Join the early access wait list'}
          </button>

          {!isSupabaseConfigured ? (
            <p className="setup-note">Supabase env vars are required before signups can be saved.</p>
          ) : null}
        </form>
      </section>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
