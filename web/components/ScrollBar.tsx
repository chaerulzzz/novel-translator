"use client";

import { useEffect, useRef, useState, useCallback } from "react";

const FADE_DELAY = 1500;
const MIN_THUMB_HEIGHT = 30;

export default function ScrollBar() {
  const trackRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLDivElement>(null);
  const [thumbHeight, setThumbHeight] = useState(50);
  const [thumbTop, setThumbTop] = useState(0);
  const [visible, setVisible] = useState(false);
  const fadeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const dragging = useRef(false);
  const dragStartY = useRef(0);
  const dragStartScroll = useRef(0);

  const updateThumb = useCallback(() => {
    const docHeight = document.documentElement.scrollHeight;
    const viewHeight = window.innerHeight;
    if (docHeight <= viewHeight) {
      setVisible(false);
      return;
    }
    const ratio = viewHeight / docHeight;
    const trackHeight = viewHeight - 16; // 8px padding top+bottom
    const h = Math.max(ratio * trackHeight, MIN_THUMB_HEIGHT);
    const scrollFraction = window.scrollY / (docHeight - viewHeight);
    const top = scrollFraction * (trackHeight - h) + 8;
    setThumbHeight(h);
    setThumbTop(top);
  }, []);

  const showAndFade = useCallback(() => {
    setVisible(true);
    if (fadeTimer.current) clearTimeout(fadeTimer.current);
    fadeTimer.current = setTimeout(() => {
      if (!dragging.current) setVisible(false);
    }, FADE_DELAY);
  }, []);

  // Listen to scroll events
  useEffect(() => {
    let ticking = false;
    function onScroll() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        updateThumb();
        if (!dragging.current) showAndFade();
        ticking = false;
      });
    }

    function onResize() {
      updateThumb();
    }

    updateThumb();
    // Show briefly on mount so user knows it exists
    showAndFade();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      if (fadeTimer.current) clearTimeout(fadeTimer.current);
    };
  }, [updateThumb, showAndFade]);

  // Touch drag handling
  const onTouchStart = useCallback((e: React.TouchEvent) => {
    dragging.current = true;
    dragStartY.current = e.touches[0].clientY;
    dragStartScroll.current = window.scrollY;
    setVisible(true);
    if (fadeTimer.current) clearTimeout(fadeTimer.current);
  }, []);

  useEffect(() => {
    function onTouchMove(e: TouchEvent) {
      if (!dragging.current) return;
      e.preventDefault();
      const deltaY = e.touches[0].clientY - dragStartY.current;
      const docHeight = document.documentElement.scrollHeight;
      const viewHeight = window.innerHeight;
      const trackHeight = viewHeight - 16;
      const scrollRange = docHeight - viewHeight;
      const scrollDelta = (deltaY / trackHeight) * scrollRange;
      window.scrollTo(0, dragStartScroll.current + scrollDelta);
    }

    function onTouchEnd() {
      if (!dragging.current) return;
      dragging.current = false;
      fadeTimer.current = setTimeout(() => setVisible(false), FADE_DELAY);
    }

    window.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("touchend", onTouchEnd);
    return () => {
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
    };
  }, []);

  // Mouse drag handling (for testing in desktop mobile emulation)
  const onMouseDown = useCallback((e: React.MouseEvent) => {
    dragging.current = true;
    dragStartY.current = e.clientY;
    dragStartScroll.current = window.scrollY;
    setVisible(true);
    if (fadeTimer.current) clearTimeout(fadeTimer.current);
    e.preventDefault();
  }, []);

  useEffect(() => {
    function onMouseMove(e: MouseEvent) {
      if (!dragging.current) return;
      const deltaY = e.clientY - dragStartY.current;
      const docHeight = document.documentElement.scrollHeight;
      const viewHeight = window.innerHeight;
      const trackHeight = viewHeight - 16;
      const scrollRange = docHeight - viewHeight;
      const scrollDelta = (deltaY / trackHeight) * scrollRange;
      window.scrollTo(0, dragStartScroll.current + scrollDelta);
    }

    function onMouseUp() {
      if (!dragging.current) return;
      dragging.current = false;
      fadeTimer.current = setTimeout(() => setVisible(false), FADE_DELAY);
    }

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, []);

  return (
    <div
      ref={trackRef}
      className={`fixed right-1 top-0 bottom-0 w-3 z-40 md:hidden transition-opacity duration-300 ${
        visible ? "opacity-100" : "opacity-0 pointer-events-none"
      }`}
    >
      <div
        ref={thumbRef}
        className="absolute right-0 w-1.5 rounded-full bg-[#666] active:bg-[#aaa] active:w-2.5 transition-all duration-150"
        style={{
          height: `${thumbHeight}px`,
          top: `${thumbTop}px`,
        }}
        onTouchStart={onTouchStart}
        onMouseDown={onMouseDown}
      />
    </div>
  );
}
