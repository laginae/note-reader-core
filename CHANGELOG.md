# Changelog

## 0.10.2

- Share Markdown fence and property boundaries between readers. Reject invalid highlight offsets and avoid registering empty layers. See [release notes](RELEASE-0.10.2.md).

## 0.10.1

- Preserve reliable timing across word segmentation differences and silent lines.
- Align Markdown selections without marking hidden comments and repair stale DOM ranges. See [release notes](RELEASE-0.10.1.md).

## 0.10.0

- Validate speech timing, map source offsets, and group adjacent Han characters where supported.
- Provide optional Markdown and PDF marks that leave document text and selections intact.
- Preserve the existing entry point. See [release notes](RELEASE-0.10.0.md) for the optional subpaths.

## 0.8.0

- Share Markdown visibility and selection masking, including note properties, code blocks and comments.
- Correct fraction order, arrows and plain-text comparisons. Preserve currency and escaped dollar signs.
- Unify PDF mathematical speech, bar geometry, table evidence and heading recognition across Obsidian hosts.
- Support HTML history, provider-specific cache keys, voice IDs and XML character filtering without host APIs.
- Keep extracted PDF, HTML and OCR text separate from Markdown visibility rules. Use sentence context for mixed-language math and suppress Markdown footnote markers.
- Share sleep scheduling, playback gain estimation, media control ownership and localized command registration.
- Preserve numeric meaning in Realtime transcript checks, including decimal separators and unambiguous English readings.
- Recognize packed PDF paths with curves and tolerate redundant graphics restores.

## 0.7.0

- Add natural prose punctuation, explicit omission and original punctuation options, with bilingual preview input.
- Add a validated speech catalog parser and endpoint selection policies. Network access remains a host responsibility.

## 0.6.0

- Share sentence offsets, protect Unicode pairs, and keep expanded pronunciation terms atomic.
- Hold the cue during practice gaps. Separate selection replay state from the cache-only guard.

## 0.5.0

- Add opt-in practice controls: sentence splitting, finite or continuous replay, interruptible gaps and a cache check before repeating selections. No speech service or storage access.

## 0.4.4

- Apply identical replacements to repeated lines inside the same PDF table. Preserve ambiguous rows if matching prose occurs outside the table or the intended replacements differ.

## 0.4.3

- Speak short numeric choices as alternatives and simple parenthesized superscripts as labels in concise mode. Preserve ordinary powers and explicit math wording.
- Share numbered display grouping, equation references, abstract and keyword separation, vector label detection and ruled table reconstruction. Keep full-table expansion out of partial reading ranges.
- No new runtime dependencies or host permissions.

## 0.4.2

- Add pure PDF display-row grouping, including a right-aligned number between two supported, aligned equations. Keep column, spacing and prose safeguards.
- Add bounded optional cached-audio checkpoint validation and unique-anchor suffix matching. Legacy reading positions remain valid without audio metadata.
- Hosts still own audio identifiers, cryptographic digests, consent, storage, scrolling and playback. No new runtime dependencies or host APIs.

## 0.4.1

- Share column-aware evidence for Roman-numbered chapters and lettered subsections in text PDFs, including same-size headings and centered title continuations.
- Correct the encoded glyph in the public strict-inequality test fixture. It now distinguishes less-than from less-than-or-equal.

## 0.4.0

- Everyday reading uses contextual simple functions, natural interval membership and once-only headers for simple tables. Multiple numeric values in a row retain their column labels.
- Add opt-in academic detail and a custom profile. Hosts can distinguish first installs from saved legacy preferences without overwriting them. Smart omissions and explicit math wording remain available.

## 0.3.2

- Export three fixed English and Chinese Markdown examples for local academic reading previews. Hosts use their actual speech formatter; this helper does not read documents, initiate synthesis or access the network.
- No change to default pronunciation, table policy, selection bounds or playback.

## 0.3.1

- Add `academicTableRepeatHeaders`, on by default. When false, read the opening headers once and then each row's values without repeating column labels.
- Export `formatTableForSpeech` so host table parsers can use the same output. Preserve row labels, order, zero values and empty-cell positions.
- Keep smart/explicit table skipping independent from header repetition. No new host APIs or dependencies are added.

## 0.3.0

- Consolidate the current desktop/mobile short-formula parser and its bounded helpers in the dependency-free core, so hosts can share one pronunciation implementation.
- Add `academicFunctionStyle` (`of` by default; `compact` optionally omits the simple-function connector in concise style) and `academicIntervalStyle` (`precise` by default; `range` optionally omits endpoint-inclusion wording in concise style).
- Support negative exponents, escaped numeric percentages, short decorated functions, Greek letters, short scripted arguments, tuples and natural short fractions. Preserve semantic labels without inferring means, bounds, derivatives or optima.
- Concise short subscripts no longer say `sub`; omission notices use `Formula.` / `公式。` with surrounding pauses. Verbose structure, explicit skipping, unknown-command safeguards and the default nonacademic `sanitizeTextForSpeech` entry point remain available.
- Add portable helper subpath exports and a shared public math corpus. Runtime code remains free of host APIs, runtime dependencies and regular-expression lookbehind.
- This is a change in the opt-in academic pronunciation contract. Hosts pinned to an older commit do not update automatically; source offsets and audio consent remain host responsibilities.

## 0.2.0

- Add `splitOpeningAudioParts(text, rapid)` for sentence-aware 20/40/remainder startup subdivision, with optional short-sentence rapid start and an `Intl.Segmenter` fallback.
- Add the opt-in `sanitizeAcademicTextForSpeech` entry point and `academic-speech` exports for concise formulas, grouped numeric citations and configurable long numeric table omission.
- Preserve existing default cleanup behavior and logical chunk APIs; callers choose when to opt in.
- Add synthetic regression tests, package-export loading without host globals, and a stricter recursive mobile runtime boundary check.
- Document integration, limitations, privacy responsibilities and API options in English and Simplified Chinese.
- No speech provider, network, credential, DOM or desktop executable integration is added. No desktop plugin or installed vault is updated by this library release.
