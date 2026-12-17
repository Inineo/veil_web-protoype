import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import handImg from './assets/hand.jpg';

export default function App() {
  const containerRef = useRef(null);
  const handRef = useRef(null);
  const glowRef = useRef(null);
  const contentRef = useRef(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      // Entrance animation
      gsap.fromTo(
        handRef.current,
        { opacity: 0, scale: 0.94, y: 30 },
        { opacity: 1, scale: 1, y: 0, duration: 1.8, ease: 'power3.out' }
      );

      gsap.fromTo(
        contentRef.current,
        { opacity: 0, y: 16 },
        { opacity: 1, y: 0, duration: 1.2, delay: 0.4, ease: 'power2.out' }
      );

      // Subtle breathing / floating motion
      gsap.to(handRef.current, {
        y: -10,
        scale: 1.015,
        duration: 4.5,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
    }, containerRef);

    // Subtle mouse parallax using quickTo for zero-allocation 60fps updates
    const handXTo = gsap.quickTo(handRef.current, 'x', { duration: 1.2, ease: 'power2.out' });
    const handRotTo = gsap.quickTo(handRef.current, 'rotation', { duration: 1.2, ease: 'power2.out' });
    const glowXTo = gsap.quickTo(glowRef.current, 'x', { duration: 1.4, ease: 'power2.out' });
    const glowYTo = gsap.quickTo(glowRef.current, 'y', { duration: 1.4, ease: 'power2.out' });

    const handleMouseMove = (e) => {
      const { innerWidth, innerHeight } = window;
      const x = (e.clientX / innerWidth - 0.5) * 24;
      const y = (e.clientY / innerHeight - 0.5) * 24;

      handXTo(-x * 0.6);
      handRotTo(x * 0.08);
      glowXTo(x * 1.5);
      glowYTo(y * 1.5);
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
      className="relative w-screen h-screen overflow-hidden select-none bg-[#ececeb] flex items-center justify-center"
    >
      {/* Ambient light & soft vignette */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 45%, rgba(255,255,255,0.95) 0%, rgba(232,232,230,0.85) 55%, rgba(195,195,193,0.9) 100%)',
        }}
      />

      {/* Interactive subtle light shift */}
      <div
        ref={glowRef}
        className="pointer-events-none absolute w-[60vw] h-[60vw] rounded-full opacity-50 blur-[100px] will-change-transform"
        style={{
          background:
            'radial-gradient(circle, rgba(255,255,255,0.9) 0%, rgba(255,255,255,0) 70%)',
        }}
      />

      {/* Diffused Hand Silhouette Behind Frosted Glass */}
      <div
        ref={handRef}
        className="pointer-events-none absolute inset-0 flex items-end justify-center mix-blend-multiply will-change-transform"
      >
        <img
          src={handImg}
          alt=""
          aria-hidden="true"
          className="h-[88vh] w-auto max-w-none translate-y-[4%] object-contain opacity-85"
          style={{
            filter: 'contrast(2.8) brightness(1.35) blur(18px)',
          }}
        />
      </div>

      {/* Frosted glass & film grain overlay */}
      <div className="pointer-events-none absolute inset-0 backdrop-blur-[2px] frosted-grain mix-blend-multiply opacity-75" />

      {/* Minimalist foreground content */}
      <main
        ref={contentRef}
        className="relative z-10 flex flex-col items-center text-center px-6"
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
