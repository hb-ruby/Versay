# Versay: Requirements

| | |
|---|---|
| **Status** | Draft |
| **Last updated** | 2026-12-22 |

## 1. Purpose

Versay is an app for memorising scripture. The user picks a verse from the Berean Standard Bible (BSB), or pastes in the text of a verse from another translation, then recites it aloud. The app turns their speech into text as they speak, compares it to the verse, and saves the verse so they can practise it again.

## 2. Functional requirements

Priority: **Must** = needed for the first version; **Should** = wanted soon after.

### Verse selection

| ID | Requirement | Priority |
|---|---|---|
| FR-1 | The user can select a verse by book, chapter and verse number (e.g. John 3:16). | Must |
| FR-1a | The user can select a range of verses within a chapter (e.g. John 1:1-5). | Must |
| FR-2 | Verses are shown in the Berean Standard Bible (BSB), which is public domain. See [Translations](#3-translations). | Must |
| FR-3 | The app shows the full text of the selected verse. | Must |
| FR-3a | The user can paste in their own verse text (e.g. from another translation) with a reference and a translation label, and practise it like any other verse. | Must |
| FR-3b | The app tells the user that, to use a translation other than the BSB, they can copy and paste the text they want to memorise. | Must |

### Recitation (speech to text)

| ID | Requirement | Priority |
|---|---|---|
| FR-4 | The user recites into a text box using their device's built-in dictation (e.g. the microphone key on the iOS keyboard). See [Platform and speech input](#4-platform-and-speech-input). | Must |
| FR-5 | While the user recites, the text box shows a live transcript of what they are saying. | Must |
| FR-5a | The user can type into the text box instead of speaking, e.g. when they can't talk aloud. | Should |
| FR-6 | When the recitation ends, the app compares the transcript to the verse text and shows which words were correct, missed, added or wrong. | Must |
| FR-7 | The comparison ignores differences that don't matter, such as punctuation, capital letters, and numbers written as digits instead of words ("3" vs "three"). | Must |
| FR-7a | The comparison is lenient: it uses the expected verse text to recognise words that dictation got slightly wrong. If what was dictated is close enough to the expected word in spelling or sound, it counts as correct. Examples: names and places ("Nick a Demus" → Nicodemus), words split or joined differently ("Beth lehem" → Bethlehem), and older wording. See [Recitation matching](#5-recitation-matching). | Must |
| FR-7b | Clear mistakes still count as mistakes. A word is only accepted if it is close to the expected word, not if it is a different real word (e.g. saying "God" where the verse says "Lord"). | Must |
| FR-7c | While the user recites, the app shows a cleaned-up version of the transcript, with corrected words, so that dictation feels smooth rather than clunky. | Should |

### Saved verses

| ID | Requirement | Priority |
|---|---|---|
| FR-8 | The user can save a verse, either a BSB verse or one they pasted in, to a list of saved verses. | Must |
| FR-9 | The user can see their saved verses and start practising any of them. | Must |
| FR-10 | The user can remove a verse from their saved list. | Must |
| FR-11 | Saved verses are kept between sessions, stored on the user's device. There are no accounts in the first version. | Must |

### Installing on iPhone

| ID | Requirement | Priority |
|---|---|---|
| FR-12 | On iPhone and iPad, Versay is used from the home screen, not in Safari. If it is opened in Safari, the app shows step-by-step instructions for adding it to the home screen instead of the app itself. | Must |
| FR-13 | On a laptop or desktop, Versay can be used directly in the browser. | Must |

## 3. Translations

**Decision (2026-12-22):** the first version uses the **Berean Standard Bible (BSB)** only. It is public domain, so it can be shown and stored without a licence.

Popular translations such as the ESV, NIV and NLT are copyrighted, and showing them in an app needs a licence or an approved API. Until then, users who want another translation can paste the text in themselves (FR-3a).

**Later:** once a non-profit organisation is set up, request access to popular translations (e.g. ESV API, API.Bible, NIV/NLT publishers). Many free API tiers are for non-commercial use only. Check each one's rules on how much text can be stored before relying on it for saved verses.

## 4. Platform and speech input

**Decision (2026-12-22):** Versay is a **progressive web app (PWA)**. It needs no App Store developer account, can be added to the iPhone home screen, and also works in a browser on a laptop.

**Speech input:** the first version uses the dictation built into the device's keyboard rather than speech recognition inside the app. The app shows a text box; the user taps it, then taps the keyboard's microphone key and recites. The text appears in the box as they speak, and the app reads it from there.

- iPhone / iPad: the microphone key on the keyboard.
- Mac: macOS Dictation (press the Fn / globe key twice by default).
- Windows: Voice Typing (Windows key + H).

What this means for the design:

- The app can't start or stop the microphone itself. The user does that from the keyboard, so the app needs clear instructions the first time.
- Dictation adds its own punctuation and capitals, and may write numbers as digits, so the comparison has to allow for that (FR-7).
- Dictation may "correct" unusual words such as names or older wording. Watch for this when testing.
- Possible later: speech recognition inside the app (the browser's Web Speech API), which could add a start/stop button. Browser support, especially in an installed PWA on iOS, needs testing first.

**Storage note:** Safari can clear a website's stored data if the site isn't used for a while. Web apps added to the home screen are treated differently, which is one reason iPhone users must install Versay to the home screen (FR-12) to keep their saved verses (FR-11).

## 5. Recitation matching

Keyboard dictation doesn't know which verse the user is reciting, so it often gets names, places and older wording slightly wrong. Versay does know, so it uses the expected text to clean up what dictation produced before comparing.

Outline of the approach:

1. **Normalise** both texts: lowercase, strip punctuation, turn digits into words.
2. **Line up** the dictated words against the verse words, allowing for missed, extra and swapped words, so one mistake doesn't throw off the rest of the verse.
3. **Fuzzy-match** each dictated word against the verse word it lines up with, by spelling (edit distance) and by sound (a phonetic algorithm such as Double Metaphone). Also try joining two dictated words, or splitting one, to catch "Beth lehem" for Bethlehem.
4. **Snap** words that are close enough to the expected word and mark them correct. Anything else stays a mistake (FR-7b).

How lenient to be is a setting to tune by testing with real dictation. Too strict feels clunky; too lenient hides real mistakes.

**Design note:** show the cleaned-up transcript (FR-7c) in a separate area, and leave the text box the user is dictating into alone. Changing the text in that box while dictation is running is likely to interrupt the dictation or move the cursor. Test this on iOS early.

## 6. Future ideas

Not committed to yet. Ideas to consider once the core features work.

- **Progress insights**: how often each verse has been practised, accuracy over time, and which verses are mastered or need work.
- **Common mistakes**: the words or phrases the user most often misses or swaps for each verse.
- **Hint / reveal mode**: hide the verse while reciting, with an option to reveal the next word if stuck.
- **Practice reminders**: suggest which saved verse to practise next, for example using spaced repetition.
- **Longer passages**: memorise a range that runs across chapters.
- **More translations**: add licensed translations once the non-profit is set up (see [Translations](#3-translations)).

## 7. Open questions

- [x] **Translation licensing**: decided. BSB for now, plus user-pasted text (see [Translations](#3-translations)).
- [x] **Platform**: decided. Progressive web app (see [Platform and speech input](#4-platform-and-speech-input)).
- [x] **Speech recognition**: decided for now. The device's built-in keyboard dictation.
- [x] **Accounts**: decided. No accounts for now; saved verses stay on the device (FR-11). Syncing between devices could come later.
- [x] **Word matching**: decided. Lenient matching against the expected text (see [Recitation matching](#5-recitation-matching)).
- [ ] **Leniency setting** (deferred to testing): exactly how close a dictated word must be to count.
- [ ] **Pass mark** (deferred to testing): does a recitation need to be 100% correct to count as "memorised", or is something like 95% enough?
