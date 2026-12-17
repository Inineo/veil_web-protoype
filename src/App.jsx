import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import FrostedHand3D from './components/FrostedHand3D';
import './App.css';

export default function App() {
  const containerRef = useRef(null);
  const glowRef = useRef(null);
  const flickerRef = useRef(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      const runFlicker = () => {
        gsap.to(flickerRef.current, {
          opacity: gsap.utils.random(0.55, 0.95),
          duration: gsap.utils.random(0.05, 0.14),
          ease: 'none',
          onComplete: () => {
            gsap.to(flickerRef.current, {
              opacity: 1,
              duration: gsap.utils.random(0.08, 0.25),
              onComplete: () => gsap.delayedCall(gsap.utils.random(1.2, 4.5), runFlicker),
            });
          },
        });
      };
      gsap.delayedCall(1.5, runFlicker);
    }, containerRef);

    const glowXTo = gsap.quickTo(glowRef.current, 'x', { duration: 0.8, ease: 'power2.out' });
    const glowYTo = gsap.quickTo(glowRef.current, 'y', { duration: 0.8, ease: 'power2.out' });
    const handleMouseMove = (e) => {
      const normX = e.clientX / window.innerWidth - 0.5;
      const normY = e.clientY / window.innerHeight - 0.5;
      glowXTo(normX * window.innerWidth * 0.4);
      glowYTo(normY * window.innerHeight * 0.4);
    };

    window.addEventListener('mousemove', handleMouseMove);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      ctx.revert();
    };
  }, []);

  return (
    <div ref={containerRef} className="veil-page relative w-screen select-none bg-[#ececeb]">
      <div
        ref={flickerRef}
        className="page-light pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 45%, rgba(238,240,242,0.92) 0%, rgba(190,194,198,0.85) 50%, rgba(22,24,28,0.72) 100%)',
        }}
      />
      <div
        ref={glowRef}
        className="pointer-events-none fixed w-[60vw] h-[60vw] rounded-full opacity-50 will-change-transform"
        style={{
          background:
            'radial-gradient(circle, rgba(255,255,255,0.9) 0%, rgba(255,255,255,0) 70%)',
        }}
      />
      <div className="hand-layer pointer-events-none fixed inset-0">
        <FrostedHand3D />
      </div>
      <div className="grain-layer pointer-events-none fixed inset-0 frosted-grain mix-blend-multiply opacity-75" />

      <section className="hero-section" aria-labelledby="hero-title">
        <main className="hero-copy">
          <span className="hero-kicker">Behind the glass</span>
          <h1 id="hero-title">Veil</h1>
          <p>A quiet space between presence and obscurity.</p>
        </main>
        <div className="scroll-cue">Scroll to discover</div>
      </section>

      <section className="story-section" aria-label="Tentang Veil">
        <header className="story-heading">
          <span className="story-kicker">A study in interaction</span>
          <h2>Di antara sentuhan<br />dan sesuatu yang samar.</h2>
        </header>

        <article className="story-row">
          <div className="story-main">
            <div className="story-label"><span>01</span><span>STACK</span></div>
            <div className="story-copy">
              <h3>Teknologi di balik permukaan.</h3>
              <p>React dan Vite menjaga pengalaman tetap ringan. Three.js dan shader GLSL membentuk kaca, embun, distorsi, serta tetesan air secara real time. GSAP menghaluskan gerak antarmuka.</p>
              <p className="story-meta">REACT · VITE · THREE.JS · GLSL · GSAP</p>
            </div>
          </div>
        </article>

        <article className="story-row story-row-reverse">
          <div className="story-main">
            <div className="story-label"><span>02</span><span>FITUR</span></div>
            <div className="story-copy">
              <h3>Permukaan yang merespons.</h3>
              <p>Siluet tangan bergerak di balik kaca buram. Tetesan meluncur di permukaan, sementara usapan jari dan telapak perlahan membuka pandangan.</p>
            </div>
          </div>
        </article>

        <article className="story-row">
          <div className="story-main">
            <div className="story-label"><span>03</span><span>USE CASE</span></div>
            <div className="story-copy">
              <h3>Ruang untuk bercerita.</h3>
              <p>Veil dapat menjadi konsep landing page produk, portofolio kreatif, instalasi digital, atau cerita interaktif yang membangun rasa ingin tahu sebelum mengungkap isinya.</p>
            </div>
          </div>
        </article>

        <footer className="story-footer"><span>VEIL</span><span>AN INTERACTIVE STUDY IN PRESENCE &amp; OBSCURITY</span></footer>
      </section>
    </div>
  );
}
