import { useCallback, useEffect, useRef } from 'react';
import gsap from 'gsap';
import FrostedHand3D from './components/FrostedHand3D';

export default function App() {
  const containerRef = useRef(null);
  const glowRef = useRef(null);
  const flickerRef = useRef(null);
  const contentRef = useRef(null);

  const handleZoomChange = useCallback((clamped, duration) => {
    if (!contentRef.current) return;
    gsap.to(contentRef.current, {
      opacity: 1 - clamped,
      duration: duration * 1.2,
      ease: clamped > 0.5 ? 'power3.out' : 'sine.inOut',
      overwrite: 'auto',
    });
  }, []);

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.fromTo(
        contentRef.current,
        { opacity: 0, y: 16 },
        { opacity: 1, y: 0, duration: 1.2, delay: 0.4, ease: 'power2.out' }
      );

      // Irregular cold light flicker
      const runFlicker = () => {
        gsap.to(flickerRef.current, {
          opacity: gsap.utils.random(0.55, 0.95),
          duration: gsap.utils.random(0.05, 0.14),
          ease: 'none',
          onComplete: () => {
            gsap.to(flickerRef.current, {
              opacity: 1,
              duration: gsap.utils.random(0.08, 0.25),
              onComplete: () => {
                gsap.delayedCall(gsap.utils.random(1.2, 4.5), runFlicker);
              },
            });
          },
        });
      };
      gsap.delayedCall(1.5, runFlicker);
    }, containerRef);

    const glowXTo = gsap.quickTo(glowRef.current, 'x', { duration: 0.8, ease: 'power2.out' });
    const glowYTo = gsap.quickTo(glowRef.current, 'y', { duration: 0.8, ease: 'power2.out' });

    const handleMouseMove = (e) => {
      const { innerWidth, innerHeight } = window;
      const normX = e.clientX / innerWidth - 0.5;
      const normY = e.clientY / innerHeight - 0.5;

      glowXTo(normX * innerWidth * 0.4);
      glowYTo(normY * innerHeight * 0.4);
    };

    window.addEventListener('mousemove', handleMouseMove);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      ctx.revert();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative w-screen h-screen overflow-hidden select-none bg-[#ececeb] flex items-center justify-center cursor-pointer"
    >
      {/* Ambient light & dark cold vignette */}
      <div
        ref={flickerRef}
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 45%, rgba(238,240,242,0.92) 0%, rgba(190,194,198,0.85) 50%, rgba(22,24,28,0.72) 100%)',
        }}
      />

      {/* Interactive subtle light shift */}
      <div
        ref={glowRef}
        className="pointer-events-none absolute w-[60vw] h-[60vw] rounded-full opacity-50 will-change-transform"
        style={{
          background:
            'radial-gradient(circle, rgba(255,255,255,0.9) 0%, rgba(255,255,255,0) 70%)',
        }}
      />

      {/* 3D Hand Behind Frosted Glass */}
      <FrostedHand3D onZoomChange={handleZoomChange} />

      {/* Film grain overlay */}
      <div className="pointer-events-none absolute inset-0 frosted-grain mix-blend-multiply opacity-75" />

      {/* Minimalist foreground content */}
      <main
        ref={contentRef}
        className="relative z-10 flex flex-col items-center text-center px-6 pointer-events-none"
      >
        <span className="text-[11px] uppercase tracking-[0.45em] text-neutral-600/80 mb-4 font-medium">
          Behind the glass
        </span>
        <h1 className="text-5xl sm:text-7xl font-light tracking-[0.22em] text-neutral-900/85 uppercase">
          Veil
        </h1>
        <p className="mt-4 max-w-md text-sm text-neutral-600/90 leading-relaxed font-normal">
          A quiet space between presence and obscurity.
        </p>
      </main>
    </div>
  );
}
