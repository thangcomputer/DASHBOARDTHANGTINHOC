import { useCallback, useMemo } from 'react';
import MatchingQuestionCard from '../dailyPractice/MatchingQuestionCard';
import CategorySortQuestion from '../dailyPractice/CategorySortQuestion';
import '../dailyPractice/dailyPracticeDew.css';

function buildUniqueLabels(entries, fallbackPrefix) {
  const counts = new Map();
  const list = Array.isArray(entries) ? entries : [];
  return list.map((entry, idx) => {
    const base = String(entry?.text || '').trim() || `${fallbackPrefix} ${idx + 1}`;
    const seen = (counts.get(base) || 0) + 1;
    counts.set(base, seen);
    const label = seen > 1 ? `${base} (${seen})` : base;
    return {
      id: String(entry?.id ?? idx),
      label,
    };
  });
}

/**
 * Interactive "Ghép cặp" adapter for Center Student Lesson Practice.
 * Maps LessonPractice { lefts: [{ id, text }], rights: [{ id, text }] }
 * cleanly into MatchingQuestionCard and emits [{ leftId, rightId }] back.
 */
export function LessonPracticeMatchInput({
  question,
  confirmed = false,
  disabled = false,
  reviewMode = false,
  reviewResult = null,
  onChange,
  onInteract,
}) {
  const done = reviewMode ? reviewResult !== null : confirmed;

  const { leftMeta, rightLabelById, rightIdByLabel, cardQuestion } = useMemo(() => {
    const lMeta = buildUniqueLabels(question?.lefts, 'Vế trái');
    const rMeta = buildUniqueLabels(question?.rights, 'Vế phải');
    return {
      leftMeta: lMeta,
      rightLabelById: new Map(rMeta.map((row) => [row.id, row.label])),
      rightIdByLabel: new Map(rMeta.map((row) => [row.label, row.id])),
      cardQuestion: {
        lefts: lMeta.map((row) => row.label),
        rights: rMeta.map((row) => row.label),
      },
    };
  }, [question?.lefts, question?.rights]);

  const { initialAssign, cardResult } = useMemo(() => {
    if (!done) return { initialAssign: null, cardResult: null };

    const leftLabelById = new Map(leftMeta.map((row) => [row.id, row.label]));
    const submittedMatches = Array.isArray(question?.answer?.matches) ? question.answer.matches : [];
    const submittedByLeft = new Map(
      submittedMatches.map((row) => [String(row.leftId), String(row.rightId)]),
    );

    const assignList = leftMeta.map((l) => {
      const pickedRightId = submittedByLeft.get(l.id);
      if (pickedRightId && rightLabelById.has(pickedRightId)) {
        return rightLabelById.get(pickedRightId);
      }
      const pair = (question?.pairs || []).find((p) => String(p.id) === l.id);
      return pair ? (rightLabelById.get(String(pair.id)) || String(pair.right || '')) : null;
    });

    const correctPairs = (question?.pairs || []).map((pair) => ({
      left: leftLabelById.get(String(pair.id)) || String(pair.left || ''),
      right: rightLabelById.get(String(pair.id)) || String(pair.right || ''),
    }));

    return {
      initialAssign: assignList,
      cardResult: {
        correct: reviewMode ? Boolean(reviewResult) : question?.correct !== false,
        correctAnswer: { pairs: correctPairs },
      },
    };
  }, [done, leftMeta, rightLabelById, question?.answer?.matches, question?.pairs, question?.correct, reviewMode, reviewResult]);

  const handleChange = useCallback((val) => {
    if (!val?.pairs || val.pairs.length !== leftMeta.length) {
      onChange?.(null);
      return;
    }
    const mapped = val.pairs.map((pair, idx) => ({
      leftId: leftMeta[idx].id,
      rightId: rightIdByLabel.get(pair.right) || '',
    }));
    if (mapped.some((row) => !row.leftId || !row.rightId)) {
      onChange?.(null);
      return;
    }
    onChange?.(mapped);
  }, [leftMeta, rightIdByLabel, onChange]);

  return (
    <MatchingQuestionCard
      question={cardQuestion}
      initialAssign={initialAssign}
      result={cardResult}
      disabled={disabled}
      onInteract={onInteract}
      onChange={handleChange}
    />
  );
}

/**
 * Interactive "Phân loại" adapter for Center Student Lesson Practice.
 * Wraps CategorySortQuestion and maps LessonPractice confirmed groups.
 */
export function LessonPracticeSortInput({
  question,
  confirmed = false,
  disabled = false,
  reviewMode = false,
  reviewResult = null,
  onChange,
  onInteract,
}) {
  const done = reviewMode ? reviewResult !== null : confirmed;

  const cardQuestion = useMemo(() => ({
    groups: Array.isArray(question?.groups) ? question.groups : [],
    items: Array.isArray(question?.items) ? question.items : [],
  }), [question?.groups, question?.items]);

  const { initialPlaced, cardResult } = useMemo(() => {
    if (!done) return { initialPlaced: null, cardResult: null };

    let placements = question?.answer?.placements;
    if (!placements || typeof placements !== 'object' || Array.isArray(placements)) {
      placements = {};
      (question?.correctGroups || []).forEach((group) => {
        (group.items || []).forEach((entry) => {
          placements[entry] = group.name;
        });
      });
    }

    return {
      initialPlaced: placements,
      cardResult: {
        correct: reviewMode ? Boolean(reviewResult) : question?.correct !== false,
        correctAnswer: { groups: Array.isArray(question?.correctGroups) ? question.correctGroups : [] },
      },
    };
  }, [done, question?.answer?.placements, question?.correctGroups, question?.correct, reviewMode, reviewResult]);

  return (
    <CategorySortQuestion
      question={cardQuestion}
      initialPlaced={initialPlaced}
      result={cardResult}
      disabled={disabled}
      onInteract={onInteract}
      onChange={onChange}
    />
  );
}
