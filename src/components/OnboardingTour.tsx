'use client';

import { useEffect, useRef } from 'react';
import { type DriveStep, type Driver, driver } from 'driver.js';
import 'driver.js/dist/driver.css';
import { ONBOARDING_TOUR_LABELS } from '../config/labelConst';
import type { TourScope } from '../lib/wishReadProgress';

interface OnboardingTourProps {
  mode: TourScope;
  onSetMenuOpen?: (open: boolean) => void;
  onFinish: () => void;
  onSkip: () => void;
}

export default function OnboardingTour({
  mode,
  onSetMenuOpen,
  onFinish,
  onSkip,
}: OnboardingTourProps) {
  const callbacksRef = useRef({ onSetMenuOpen, onFinish, onSkip });
  callbacksRef.current = { onSetMenuOpen, onFinish, onSkip };

  useEffect(() => {
    const rawSteps =
      mode === 'couple'
        ? ONBOARDING_TOUR_LABELS.coupleSteps
        : mode === 'wishForm'
        ? ONBOARDING_TOUR_LABELS.wishFormSteps
        : mode === 'coupleForm'
        ? ONBOARDING_TOUR_LABELS.coupleFormSteps
        : ONBOARDING_TOUR_LABELS.publicSteps;
    const isModalFormTour = mode === 'wishForm' || mode === 'coupleForm';

    let completed = false;
    let disposed = false;
    let menuOpenNow = false;
    let navTimer: number | null = null;
    let instance: Driver | null = null;

    function driveStepWithScroll(targetIdx: number): void {
      if (!instance || disposed) return;
      const spec = rawSteps[targetIdx];
      if (isModalFormTour && spec?.targetSelector) {
        const el = document.querySelector<HTMLElement>(spec.targetSelector);
        if (el) {
          el.scrollIntoView({ behavior: 'instant', block: 'center' });
          requestAnimationFrame(() => {
            if (!disposed) instance?.drive(targetIdx);
          });
          return;
        }
      }
      instance.drive(targetIdx);
    }

    function navigateWithMenuSync(targetIdx: number): void {
      if (!instance || disposed) return;
      if (navTimer !== null) {
        window.clearTimeout(navTimer);
        navTimer = null;
      }
      if (targetIdx < 0 || targetIdx >= rawSteps.length) {
        completed = targetIdx >= rawSteps.length;
        instance.destroy();
        return;
      }

      const nextSpec = rawSteps[targetIdx];
      const needOpen = nextSpec.requiresMenuOpen;
      const justOpeningMenu = needOpen && !menuOpenNow;
      menuOpenNow = needOpen;
      callbacksRef.current.onSetMenuOpen?.(needOpen);

      if (justOpeningMenu) {
        // Wait for .action-bar drop animation (180ms) to settle so spotlight aligns pixel-perfectly
        navTimer = window.setTimeout(() => {
          navTimer = null;
          driveStepWithScroll(targetIdx);
        }, 210);
      } else {
        driveStepWithScroll(targetIdx);
      }
    }

    const isNarrow =
      typeof window !== 'undefined' && window.innerWidth <= 680;

    const driverSteps: DriveStep[] = rawSteps.map((step, idx) => ({
      ...(step.targetSelector ? { element: step.targetSelector } : {}),
      popover: {
        title: step.title,
        description: step.description,
        side: isNarrow && step.side === 'left' ? 'bottom' : step.side,
        align: isNarrow && step.side === 'left' ? 'end' : step.align,
        onNextClick: () => {
          navigateWithMenuSync(idx + 1);
        },
        onPrevClick: () => {
          navigateWithMenuSync(idx - 1);
        },
      },
    }));

    instance = driver({
      steps: driverSteps,
      animate: true,
      duration: 360,
      smoothScroll: false,
      allowClose: true,
      overlayClickBehavior: 'none',
      disableActiveInteraction: true,
      allowKeyboardControl: true,
      overlayColor: '#030816',
      overlayOpacity: 0.74,
      stagePadding: 8,
      stageRadius: 16,
      popoverOffset: 14,
      popoverClass: 'noel-driver-popover',
      showProgress: true,
      progressText: ONBOARDING_TOUR_LABELS.progressText,
      nextBtnText: ONBOARDING_TOUR_LABELS.nextBtn,
      prevBtnText: ONBOARDING_TOUR_LABELS.prevBtn,
      doneBtnText: ONBOARDING_TOUR_LABELS.finishBtn,
      showButtons: ['next', 'previous', 'close'],
      onPopoverRender: (popover, opts) => {
        // Add an explicit "Bỏ qua" button right inside the footer so users can skip in 1 tap
        if (popover.footer && !popover.footer.querySelector('.noel-driver-skip-btn')) {
          const skipBtn = document.createElement('button');
          skipBtn.type = 'button';
          skipBtn.className = 'noel-driver-skip-btn';
          skipBtn.textContent = ONBOARDING_TOUR_LABELS.skipBtn;
          skipBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            completed = false;
            opts.driver.destroy();
          });
          popover.footer.insertBefore(skipBtn, popover.footerButtons);
        }
      },
      onDestroyed: (_el, _step, opts) => {
        if (disposed) return;
        callbacksRef.current.onSetMenuOpen?.(false);
        if (completed || opts.reason === 'done') {
          callbacksRef.current.onFinish();
        } else {
          callbacksRef.current.onSkip();
        }
      },
    });

    // Ensure menu starts closed for Step 1, then launch the spotlight tour
    callbacksRef.current.onSetMenuOpen?.(false);
    const startTimer = window.setTimeout(() => {
      if (!disposed) {
        driveStepWithScroll(0);
      }
    }, 60);

    return () => {
      disposed = true;
      window.clearTimeout(startTimer);
      if (navTimer !== null) {
        window.clearTimeout(navTimer);
      }
      callbacksRef.current.onSetMenuOpen?.(false);
      if (instance?.isActive()) {
        instance.destroy();
      }
    };
  }, [mode]);

  return null;
}
