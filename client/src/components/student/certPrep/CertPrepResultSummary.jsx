import { useState } from 'react';
import { formatDateTime, formatDuration, localeLabel } from './certPrepStudentLabels';
import CertPrepResultStats from './CertPrepResultStats';
import ShareAchievementModal, { ShareTriggerButton } from '../ShareAchievementModal';
import { buildExamShareData } from '../../../../../shared/dailyPractice/shareAchievement.mjs';

export default function CertPrepResultSummary({ result }) {
  const [shareOpen, setShareOpen] = useState(false);
  if (!result) return null;
  const passed = result.passed === true;
  const title = [result.course?.name, result.level?.title].filter(Boolean).join(' · ');
  return (
    <section className="cms-card p-5 sm:p-8 text-center space-y-4">
      <p className="text-[11px] font-black  tracking-wide text-slate-400">Kết quả bài thi</p>
      <div>
        {title ? <p className="text-sm font-bold text-slate-500">{title}</p> : null}
        <h2 className="text-xl sm:text-2xl font-black text-slate-900">{result.test?.name || 'Bài kiểm tra'}</h2>
        <p className="text-sm font-semibold text-slate-500 mt-1">{localeLabel(result.locale)}</p>
      </div>
      <p className="text-4xl sm:text-5xl font-black tabular-nums text-slate-900">
        {result.score} <span className="text-2xl text-slate-400">/ {result.scoreMax}</span>
      </p>
      <p className={`text-lg font-black ${passed ? 'text-emerald-700' : 'text-red-600'}`}>
        {passed ? 'Đạt' : 'Chưa đạt'}
      </p>
      <p className="text-sm text-slate-600">
        Điểm đạt: <span className="font-bold">{result.passingScore}</span>
        {' · '}
        Điểm của bạn: <span className="font-bold">{result.score}</span>
      </p>
      <CertPrepResultStats result={result} />
      <div className="text-sm text-slate-600 space-y-1 pt-2">
        <p>Bắt đầu: {formatDateTime(result.startedAt) || '-'}</p>
        <p>Nộp bài: {formatDateTime(result.submittedAt) || '-'}</p>
        <p>Thời gian làm: {formatDuration(result.durationSeconds)}</p>
        <p>Thời gian giới hạn: {result.timeLimitMinutes} phút</p>
      </div>
      <div className="pt-2 flex justify-center">
        <ShareTriggerButton
          onClick={() => setShareOpen(true)}
          label="Chia sẻ kết quả"
        />
      </div>
      <ShareAchievementModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        data={buildExamShareData({
          title: result.test?.name || title || 'Đề luyện thi MOS/IC3',
          kindLabel: 'LUYỆN THI MOS / IC3',
          score: result.score ?? 0,
          scoreMax: result.scoreMax ?? 100,
          correctCount: result.correctCount ?? result.correct ?? 0,
          totalQuestions: result.totalQuestions ?? result.total ?? 0,
          passed,
          durationSeconds: result.durationSeconds,
          timeLimitMinutes: result.timeLimitMinutes,
        })}
      />
    </section>
  );
}
