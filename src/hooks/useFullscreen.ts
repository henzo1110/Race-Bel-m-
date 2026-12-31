import { useCallback, useEffect, useState } from 'react';

interface WebkitDocument extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void>;
}

interface WebkitElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void>;
}

interface LockableOrientation {
  lock?: (orientation: string) => Promise<void>;
  unlock?: () => void;
}

export function useFullscreen() {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);
  const [supported, setSupported] = useState(true);

  const checkOrientation = useCallback(() => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    setIsPortraitMobile(h > w && w < 768);
  }, []);

  useEffect(() => {
    const doc = document as WebkitDocument;
    const el = document.documentElement as WebkitElement;
    setSupported(Boolean(el.requestFullscreen || el.webkitRequestFullscreen));

    const handleFsChange = () => {
      const active = Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
      setIsFullscreen(active);
      // Dispatch resize so Three.js renderer updates aspect & resolution cleanly
      window.dispatchEvent(new Event('resize'));
      setTimeout(() => window.dispatchEvent(new Event('resize')), 120);
    };

    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);
    document.addEventListener('fullscreenchange', handleFsChange);
    document.addEventListener('webkitfullscreenchange', handleFsChange);

    return () => {
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
      document.removeEventListener('fullscreenchange', handleFsChange);
      document.removeEventListener('webkitfullscreenchange', handleFsChange);
    };
  }, [checkOrientation]);

  const enterFullscreenLandscape = useCallback(async () => {
    const el = document.documentElement as WebkitElement;
    try {
      if (el.requestFullscreen) {
        await el.requestFullscreen();
      } else if (el.webkitRequestFullscreen) {
        await el.webkitRequestFullscreen();
      }
    } catch {
      // Browser may block fullscreen outside direct gesture or inside restricted iframe
    }
    try {
      const orientation = screen.orientation as unknown as LockableOrientation | undefined;
      if (orientation && typeof orientation.lock === 'function') {
        await orientation.lock('landscape');
      }
    } catch {
      // Orientation lock isn't supported on all browsers (e.g. iOS Safari / desktop)
    }
    window.dispatchEvent(new Event('resize'));
  }, []);

  const exitFullscreen = useCallback(async () => {
    const doc = document as WebkitDocument;
    try {
      if (doc.exitFullscreen) {
        await doc.exitFullscreen();
      } else if (doc.webkitExitFullscreen) {
        await doc.webkitExitFullscreen();
      }
    } catch {
      // Ignore
    }
    try {
      const orientation = screen.orientation as unknown as LockableOrientation | undefined;
      if (orientation && typeof orientation.unlock === 'function') {
        orientation.unlock();
      }
    } catch {
      // Ignore
    }
    window.dispatchEvent(new Event('resize'));
  }, []);

  const toggleFullscreen = useCallback(async () => {
    if (isFullscreen) {
      await exitFullscreen();
    } else {
      await enterFullscreenLandscape();
    }
  }, [isFullscreen, enterFullscreenLandscape, exitFullscreen]);

  return {
    isFullscreen,
    isPortraitMobile,
    supported,
    enterFullscreenLandscape,
    exitFullscreen,
    toggleFullscreen,
  };
}
