# Fix log

Bugs found in real use, what caused them, and the fix. Every fix is in the shipped code, so it applies to all accounts. Add a line here whenever a bug is fixed. Tests for the exam reader are in `tests/exam-reader.test.js`.

## Exam Builder

| Date | What went wrong | Cause | Fix |
|---|---|---|---|
| 2026-12-01 | Upload failed on scanned PDFs | Scans with a hidden text layer were sent to the text parser | `pdfIsPictures`: picture-based PDFs always go to the page reader |
| 2026-12-01 | Fewer questions than the exam has (42 or 48 of 50) | A misread item number made two questions merge and one overwrite the other | Questions merge only when stem and choices match (`vqTwin`, `vqSameQ`). Numbering follows page order (`vqNumber`) |
| 2026-12-01 | A re-read question was dropped | Order within a page used read order, not the printed number | Within a page, sort by the printed number |
| 2026-12-02 | Two questions sharing one vignette became one | Same stem was treated as the same question | Same stem with different choices stays separate (`amb` rule in `vqFrom`) |
| 2026-12-02 | Questions missing or duplicated near loading screens | The header item number lags one behind on a loading screenshot | The number printed beside the question wins. The header is used only when nothing is printed (`READ_Q`, `READ_A`) |
| 2026-12-02 | Answers file never paired with its questions | Name tags such as "v1", "[wide]", "(sp)", "Answers & Explanations" broke name matching | `exClean` strips those tags before matching |
| 2026-12-02 | Re-reading a questions file lost its answers | Old answers were matched by item number only, and numbers had shifted | Also match by stem and choices (`vqSameQ`) |
| 2026-12-02 | Deleted exams came back from another browser | Other browsers re-uploaded their local copy | Exams already synced and missing on the server are dropped on pull (`sv` flag) |
| 2026-12-02 | Last question missing when the questions PDF ends one page short | The page is not in the file | Known limit. The exam shows "Missing question N". Take it from the answers PDF |
| 2026-12-02 | The second question of an item set got no answer | Its stem opens with the shared instruction line, so the answer's opening words did not match and the answer was sent to another question that opens with the same words | The numbered question wins when its stem holds those words anywhere. Another question is used only when exactly one matches (`applyAnswers`) |
| 2026-12-02 | A question carried another question's answer and explanation | Follows from the item-set bug: the stray answer landed on a later question that opens with the same six words, and that question's own answer could not replace it. Seen on 2 answers in 12 re-read exams | Same fix as the item-set row. A fresh read of an answers file now replaces what an older read left, so re-dropping the answers PDF repairs an exam. Note: two questions on one topic can share an opening explanation sentence, which is not a sign of this bug |
| 2026-12-02 | Reading stopped forever on "Double-checking ... 3 of 3 pages" and the queue behind it never ran | A page request that never came back had no time limit | Each page request is dropped after 2 minutes and tried again. Saving figures is capped too (`visionRead`, `exLimit`) |
| 2026-12-02 | Answer keys left some answers blank | The key gives the answer as words with no letter ("29) Pyloric stenosis"), or as a lowercase or indented line ("    5.b") | An answer is taken as a letter, a lettered line, or words matched to the choice text (`exAnsLetter`, `exOptByText`). If an answer is still not found, the coach works it out, the question is marked in review, the student gets a note that closes only with "Report and close", and a report is sent automatically (`exGapNote`). Tests in `tests/exam-answers.test.js` |
| 2026-12-02 | A question kept only its first few choices | The list ran onto the next page, which has no item number, so the reader did not join it to the question before | A page with no number joins the question before when its choices repeat and extend that list, pick up at the next letter, or the question had none yet (`vqFrom`). A question left with under 3 choices or skipped letters is flagged to the student and reported automatically (`exCutNote`) |
| 2026-12-02 | A question was dropped in the newer exam layout | The stem and its choices sat on two pages and no number is printed beside the stem, only "Item 35 of 50" in the header | The reader now reports both numbers for every question and they are checked against each other (`vqNums`). If one is missing or they disagree, the other takes over and the question is marked. Two pages with one number, the first with no choices, are joined (`vqFrom`). Red mark: choices cut off, answer worked out by the coach, or no answer. Yellow mark: number taken from the header as an exception, numbers disagreed, or numbered by position (`exFlags`). A form with a missing question or more than two marks is reported automatically |
| 2026-12-03 | A question was lost when the one before it took its number | A printed number was misread one too high, two questions then held the same number, and the second was dropped | The earlier question steps back to the free number and is marked yellow (`vqNumber`) |
| 2026-12-03 | A question was dropped when a full-page figure sat between its stem and its choices | The two halves were more than one page apart, so they were not joined | Halves with one number are joined up to three pages apart when the first has no choices (`vqFrom`) |
| 2026-12-03 | Whole forms were marked yellow | Forms with no item numbers at all are numbered by position, and every question was marked for it | A question numbered by position is marked only when there is more than one way to number it (`vqNumber`) |
| 2026-12-03 | A typed key's lines such as "5.b" were missed when the key was read as pictures | The typed-line pass ran only when the key was read as text | The typed-line pass now runs after the picture pass too, before the coach is asked (`exKeyLines`) |

## Coach

| Date | What went wrong | Cause | Fix |
|---|---|---|---|
| 2026-12-02 | "[object Object]" shown above the steps | Exam Builder added a function named `stemHTML`, which replaced the coach's function of the same name | Renamed to `exStemHTML`. Rule: every function in `exam.js` starts with `ex`, `vq` or `nb` |
