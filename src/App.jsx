import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import handImg from './assets/hand.jpg';

export default function App() {
  const containerRef = useRef(null);
  const handRef = useRef(null);
  const imgRef = useRef(null);
  const glowRef = useRef(null);
  const contentRef = useRef(null);

  useEffect(() => {
    const proximityState = { value: 0, isPressed: false };
    const blurState = { px: 12 };
    let scrollTimeout = null;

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

      // Subtle breathing motion on the inner image
      gsap.to(imgRef.current, {
        y: -10,
        duration: 4.5,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
    }, containerRef);

    // Zero-allocation quickTo setters for responsive mouse follow
    const handXTo = gsap.quickTo(handRef.current, 'x', { duration: 0.3, ease: 'power2.out' });
    const handYTo = gsap.quickTo(handRef.current, 'y', { duration: 0.3, ease: 'power2.out' });
    const handRotTo = gsap.quickTo(handRef.current, 'rotation', { duration: 0.6, ease: 'power2.out' });
    const glowXTo = gsap.quickTo(glowRef.current, 'x', { duration: 0.8, ease: 'power2.out' });
    const glowYTo = gsap.quickTo(glowRef.current, 'y', { duration: 0.8, ease: 'power2.out' });

    const applyProximity = (target, duration = 0.5) => {
      const clamped = Math.max(0, Math.min(1, target));
      proximityState.value = clamped;

      const targetScale = 1 + clamped * 0.2;
      const targetBlur = 12 - clamped * 9.5;

      gsap.to(handRef.current, {
        scale: targetScale,
        duration,
        ease: 'power2.out',
        overwrite: 'auto',
      });

      gsap.to(blurState, {
        px: targetBlur,
        duration,
        ease: 'power2.out',
        overwrite: 'auto',
        onUpdate: () => {
          if (imgRef.current) {
            imgRef.current.style.filter = `contrast(2.8) brightness(1.35) blur(${blurState.px.toFixed(1)}px)`;
          }
        },
      });
    };

    const handleMouseMove = (e) => {
      const { innerWidth, innerHeight } = window;
      const normX = e.clientX / innerWidth - 0.5;
      const normY = e.clientY / innerHeight - 0.5;

      handXTo(normX * innerWidth * 0.65);
      handYTo(Math.max(0, normY * 40));
      handRotTo(normX * 14);

      glowXTo(normX * innerWidth * 0.4);
      glowYTo(normY * innerHeight * 0.4);
    };

    const handlePointerDown = () => {
      proximityState.isPressed = true;
      clearTimeout(scrollTimeout);
      applyProximity(1, 0.45);
    };

    const handlePointerUp = () => {
      proximityState.isPressed = false;
      applyProximity(0, 1.2);
    };

    const handleWheel = () => {
      if (proximityState.value < 1) {
        applyProximity(1, 0.45);
      }
      clearTimeout(scrollTimeout);
      scrollTimeout = setTimeout(() => {
        if (!proximityState.isPressed) {
          applyProximity(0, 1.4);
        }
      }, 700);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    window.addEventListener('wheel', handleWheel, { passive: true });

    return () => {
      clearTimeout(scrollTimeout);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      window.removeEventListener('wheel', handleWheel);
      ctx.revert();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative w-screen h-screen overflow-hidden select-none bg-[#ececeb] flex items-center justify-center cursor-pointer"
    >
      {/* Ambient light & soft vignette */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 45%, rgba(255,255,255,0.95) 0%, rgba(232,232,230,0.85) 55%, rgba(195,195,193,0.9) 100%)',
        }}
      />

      {/* Interactive subtle light shift (radial-gradient is already soft, no heavy blur needed) */}
      <div
        ref={glowRef}
        className="pointer-events-none absolute w-[60vw] h-[60vw] rounded-full opacity-50 will-change-transform"
        style={{
          background:
            'radial-gradient(circle, rgba(255,255,255,0.9) 0%, rgba(255,255,255,0) 70%)',
        }}
      />

      {/* Diffused Hand Silhouette Behind Frosted Glass */}
      <div
        ref={handRef}
        className="pointer-events-none absolute inset-0 flex items-end justify-center mix-blend-multiply will-change-transform origin-bottom"
      >
        <div
          ref={imgRef}
          className="pt-12 px-12 pb-0 will-change-transform"
          style={{
            filter: 'contrast(2.8) brightness(1.35) blur(12px)',
          }}
        >
          <img
            src={handImg}
            alt=""
            aria-hidden="true"
            className="h-[76vh] w-auto max-w-none translate-y-[18%] object-contain opacity-85"
            style={{
              maskImage: 'linear-gradient(to bottom, black 72%, transparent 88%)',
              WebkitMaskImage: 'linear-gradient(to bottom, black 72%, transparent 88%)',
            }}
          />
        </div>
      </div>

      {/* Film grain overlay (without expensive full-screen backdrop-blur) */}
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
