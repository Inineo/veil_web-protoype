import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import handImg from './assets/hand.png';

export default function App() {
  const containerRef = useRef(null);
  const handRef = useRef(null);
  const imgRef = useRef(null);
  const glowRef = useRef(null);
  const flickerRef = useRef(null);
  const contentRef = useRef(null);

  useEffect(() => {
    const proximityState = { value: 0, isPressed: false };
    const blurState = { px: 5 };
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

    // Zero-allocation quickTo setters for responsive mouse follow
    const handXTo = gsap.quickTo(handRef.current, 'x', { duration: 0.3, ease: 'power2.out' });
    const handYTo = gsap.quickTo(handRef.current, 'y', { duration: 0.3, ease: 'power2.out' });
    const handRotTo = gsap.quickTo(handRef.current, 'rotation', { duration: 0.6, ease: 'power2.out' });
    const glowXTo = gsap.quickTo(glowRef.current, 'x', { duration: 0.8, ease: 'power2.out' });
    const glowYTo = gsap.quickTo(glowRef.current, 'y', { duration: 0.8, ease: 'power2.out' });

    let tremorTween = null;

    const applyProximity = (target, duration = 0.5, liftUp = false) => {
      const clamped = Math.max(0, Math.min(1, target));
      proximityState.value = clamped;

      const targetScale = 1 + clamped * 0.24;
      const targetBlur = 5 - clamped * 5; // 5px saat zoom out -> 0px saat zoom in
      const easeType = clamped > 0.5 ? 'power3.out' : 'sine.inOut';

      // Tremor effect when hand presses close to the glass
      if (clamped > 0.5) {
        if (!tremorTween) {
          tremorTween = gsap.to(imgRef.current, {
            x: 'random(-3, 3)',
            duration: 0.06,
            repeat: -1,
            repeatRefresh: true,
            ease: 'none',
          });
        }
      } else if (tremorTween) {
        tremorTween.kill();
        tremorTween = null;
        gsap.to(imgRef.current, { x: 0, duration: 0.25, ease: 'power2.out' });
      }

      gsap.to(handRef.current, {
        scale: targetScale,
        duration,
        ease: easeType,
        overwrite: 'auto',
      });

      const innerImg = imgRef.current?.querySelector('img');
      if (innerImg) {
        gsap.to(innerImg, {
          y: liftUp ? -clamped * 36 : 0,
          duration,
          ease: easeType,
          overwrite: 'auto',
        });
      }

      gsap.to(blurState, {
        px: targetBlur,
        duration,
        ease: easeType,
        overwrite: 'auto',
        onUpdate: () => {
          if (imgRef.current) {
            const zoomProgress = (5 - blurState.px) / 5;
            const brightness = 1 - zoomProgress * 0.35;
            imgRef.current.style.filter = `blur(${blurState.px.toFixed(1)}px) brightness(${brightness.toFixed(2)})`;
          }
        },
      });
    };

    const handleMouseMove = (e) => {
      const { innerWidth, innerHeight } = window;
      const normX = e.clientX / innerWidth - 0.5;
      const normY = e.clientY / innerHeight - 0.5;

      handXTo(normX * innerWidth * 0.65);
      // Stay at bottom for middle/bottom cursor; reach upward when cursor is at top
      handYTo(normY < -0.15 ? (normY + 0.15) * 140 : 0);
      handRotTo(normX * 14);

      glowXTo(normX * innerWidth * 0.4);
      glowYTo(normY * innerHeight * 0.4);
    };

    const handlePointerDown = (e) => {
      proximityState.isPressed = true;
      clearTimeout(scrollTimeout);
      const isTopArea = e.clientY < window.innerHeight * 0.35;
      applyProximity(1, 0.45, isTopArea);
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
      if (tremorTween) tremorTween.kill();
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
      {/* Ambient light & dark cold vignette */}
      <div
        ref={flickerRef}
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 45%, rgba(238,240,242,0.92) 0%, rgba(190,194,198,0.85) 50%, rgba(22,24,28,0.72) 100%)',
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
            filter: 'blur(5px)',
          }}
        >
          <div className="translate-y-[32%]">
            <img
              src={handImg}
              alt=""
              aria-hidden="true"
              className="h-[124vh] w-auto max-w-none object-contain opacity-100"
              style={{
                maskImage:
                  'radial-gradient(ellipse 58% 60% at 50% 28%, black 26%, rgba(0,0,0,0.55) 50%, rgba(0,0,0,0.12) 72%, transparent 88%)',
                WebkitMaskImage:
                  'radial-gradient(ellipse 58% 60% at 50% 28%, black 26%, rgba(0,0,0,0.55) 50%, rgba(0,0,0,0.12) 72%, transparent 88%)',
              }}
            />
          </div>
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
