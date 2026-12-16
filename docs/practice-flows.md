# Practice flows

Practice has three learner actions: grammar review, vocabulary review, and initial training. Pronunciation practice is reached from its own Home button and overview route.

## Grammar and vocabulary review

Routes are **/practice**, **/practice/grammar**, and **/practice/vocabulary**. The first two open grammar review. Their route loaders ensure a review package before navigation; the page subscribes to that same package through **useDataPackage**.

Candidates must be active, initiated, not mastered in the chosen direction, enabled in that direction, and due. When a review package is first built, Czech-to-English is selected if it has due items; otherwise it can fall back to English-to-Czech. Items are ordered by schedule and curriculum position.

The package includes review entries, fallback decks, availability, sound groups, and each entry's note and grammar context. On a revealed review card, the choices are Repeat, Znám, and Snadné. Repeat decreases progress by one step, Znám increases it by one step, and Snadné increases it by four steps. When an answer is submitted, the local write completes before the queue advances. If it fails, the current item remains available to retry. Successful writes update the data manager.

The current queue remains local to the active practice session. Updated package data does not reorder it; the new package is used by the next session. A still-due answered item may re-enter the queue according to the active queue rules.

## Initial training

Route: **/practice/initial-training**. The loader prepares the next eligible lesson before navigation. It includes its items, grammar context, note, and sound groups.

The first unfinished lesson in curriculum order takes priority over unstarted lessons, regardless of date or review counts. Starting a lesson records started_at in user_lessons. Training includes unstarted, active items enabled for Czech-to-English.

An incorrect answer queues the item for another attempt without saving progress. A correct answer saves progress 1 and the same first review time in both directions (10 minutes with 20% variation). An explicit skip marks both directions mastered. Once the queue is empty, the app records completed_at in user_lessons.

There is no persisted practice-session table. Reloading reconstructs the next eligible lesson from saved progress; the in-memory retry order is lost.

## Grammar context

Grammar structures and examples come from groups, group_relations, and group_items. lessons.group_id connects a lesson to its grammar context. These fields are assembled by data-package builders rather than loaded separately by the page.
