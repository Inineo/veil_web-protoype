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
          <span className="hero-kicker" data-hand-text="Behind the glass">Behind the glass</span>
          <h1 id="hero-title" data-hand-text="Veil">Veil</h1>
          <p data-hand-text="A quiet space between presence and obscurity.">A quiet space between presence and obscurity.</p>
        </main>
        <div className="scroll-cue" data-hand-text="Scroll to discover">Scroll to discover</div>
      </section>

      <section className="story-section" aria-label="Tentang Veil">
        <header className="story-heading">
          <span className="story-kicker" data-hand-text="A study in interaction">A study in interaction</span>
          <h2><span data-hand-text="Di antara sentuhan">Di antara sentuhan</span><br /><span data-hand-text="dan sesuatu yang samar.">dan sesuatu yang samar.</span></h2>
        </header>

        <article className="story-row">
          <div className="story-main">
            <div className="story-label"><span data-hand-text="01">01</span><span data-hand-text="STACK">STACK</span></div>
            <div className="story-copy">
              <h3 data-hand-text="Teknologi di balik permukaan.">Teknologi di balik permukaan.</h3>
              <p data-hand-text="React dan Vite menjaga pengalaman tetap ringan. Three.js dan shader GLSL membentuk kaca, embun, distorsi, serta tetesan air secara real time. GSAP menghaluskan gerak antarmuka.">React dan Vite menjaga pengalaman tetap ringan. Three.js dan shader GLSL membentuk kaca, embun, distorsi, serta tetesan air secara real time. GSAP menghaluskan gerak antarmuka.</p>
              <p className="story-meta" data-hand-text="REACT · VITE · THREE.JS · GLSL · GSAP">REACT · VITE · THREE.JS · GLSL · GSAP</p>
            </div>
          </div>
        </article>

        <article className="story-row story-row-reverse">
          <div className="story-main">
            <div className="story-label"><span data-hand-text="02">02</span><span data-hand-text="FITUR">FITUR</span></div>
            <div className="story-copy">
              <h3 data-hand-text="Permukaan yang merespons.">Permukaan yang merespons.</h3>
              <p data-hand-text="Siluet tangan bergerak di balik kaca buram. Tetesan meluncur di permukaan, sementara usapan jari dan telapak perlahan membuka pandangan.">Siluet tangan bergerak di balik kaca buram. Tetesan meluncur di permukaan, sementara usapan jari dan telapak perlahan membuka pandangan.</p>
            </div>
          </div>
        </article>

        <article className="story-row">
          <div className="story-main">
            <div className="story-label"><span data-hand-text="03">03</span><span data-hand-text="USE CASE">USE CASE</span></div>
            <div className="story-copy">
              <h3 data-hand-text="Ruang untuk bercerita.">Ruang untuk bercerita.</h3>
              <p data-hand-text="Veil dapat menjadi konsep landing page produk, portofolio kreatif, instalasi digital, atau cerita interaktif yang membangun rasa ingin tahu sebelum mengungkap isinya.">Veil dapat menjadi konsep landing page produk, portofolio kreatif, instalasi digital, atau cerita interaktif yang membangun rasa ingin tahu sebelum mengungkap isinya.</p>
            </div>
          </div>
        </article>

        <footer className="story-footer">
          <span data-hand-text="VEIL">VEIL</span>
          <span data-hand-text="AN INTERACTIVE STUDY IN PRESENCE &amp; OBSCURITY">AN INTERACTIVE STUDY IN PRESENCE &amp; OBSCURITY</span>
          <span data-hand-text="MADE BY KIBI — FIGRIAONE">MADE BY KIBI — FIGRIAONE</span>
        </footer>
      </section>
    </div>
  );
}
