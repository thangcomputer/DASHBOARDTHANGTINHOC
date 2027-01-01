import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { getGiaSuTinHoc24hThemeAttr, isGiaSuTinHoc24hAccount } from '../../../utils/giaSuTinHoc24hTheme';
import Celebration from './Celebration';
import PracticeCompletionModal from './PracticeCompletionModal';
import PracticeReviewModal from './PracticeReviewModal';
import StageUnlockBadgeModal from './StageUnlockBadgeModal';
import StreakCelebrationModal from './StreakCelebrationModal';
import './achievementPopup.css';

export default function PracticeFinishOverlay({
  summary,
  activeCelebration = null,
  onAdvanceQueue,
  onEnterNextStage,
  onDismiss,
  onContinue,
  onReplay,
  onRelatedVideo: _onRelatedVideo,
}) {
  const [reviewOpen, setReviewOpen] = useState(false);
  const reviewItems = (summary?.reviewAll?.length ? summary.reviewAll : summary?.review) || [];
  const isGiaSuTinHoc24h = isGiaSuTinHoc24hAccount();

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const renderBody = () => {
    if (isGiaSuTinHoc24h && activeCelebration) {
      if (activeCelebration.type === 'stage_unlock') {
        return (
          <div className="flex min-h-full items-center justify-center px-3 py-6">
            <StageUnlockBadgeModal
              {...(activeCelebration.payload || {})}
              summary={activeCelebration.payload?.summary || summary}
              onEnterNextStage={onEnterNextStage || onAdvanceQueue || onContinue}
              onClose={onDismiss}
            />
          </div>
        );
      }

      if (activeCelebration.type === 'streak') {
        return (
          <div className="flex min-h-full items-center justify-center px-3 py-6">
            <StreakCelebrationModal
              streakDays={activeCelebration.payload?.streakDays}
              week={activeCelebration.payload?.week}
              todayKey={activeCelebration.payload?.todayKey}
              onContinue={onAdvanceQueue || onContinue}
              onClose={onAdvanceQueue || onDismiss}
            />
          </div>
        );
      }

      return (
        <div className="flex min-h-full items-center justify-center px-3 py-6">
          <PracticeCompletionModal
            summary={summary}
            eventKey={summary?.sessionId || summary?.id || ''}
            onContinue={onAdvanceQueue || onContinue}
            onReviewResults={() => setReviewOpen(true)}
            onReplay={onReplay}
            onDismiss={onDismiss}
            onClose={onDismiss}
          />
        </div>
      );
    }

    return (
      <Celebration
        summary={summary}
        onDone={onContinue}
        onClose={onDismiss}
        onReviewResults={() => setReviewOpen(true)}
        onReplay={onReplay}
      />
    );
  };

  return createPortal(
    <div data-theme={getGiaSuTinHoc24hThemeAttr()}>
      <div className="dp-practice-finish-scrim dew-backdrop-in fixed inset-0 z-[9600] overflow-y-auto bg-slate-900/25 backdrop-blur-xs" role="dialog" aria-modal="true">
        <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
          <div className="dew-water-orb left-6 top-14 h-12 w-12 opacity-75" />
          <div className="dew-water-orb right-10 top-20 h-16 w-16 opacity-70" />
          <div className="dew-water-orb bottom-12 left-12 h-14 w-14 opacity-70" />
          <div className="dew-water-orb bottom-14 right-14 h-10 w-10 opacity-70" />
          <div className="dew-water-orb left-10 top-1/2 h-6 w-6 opacity-60" />
        </div>
        {renderBody()}
      </div>
      {reviewOpen ? (
        <PracticeReviewModal review={reviewItems} onClose={() => setReviewOpen(false)} />
      ) : null}
    </div>,
    document.body,
  );
}
