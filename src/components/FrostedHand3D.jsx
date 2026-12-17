import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import gsap from 'gsap';

function traceHandPath(ctx) {
  ctx.beginPath();
  // Bottom-left forearm
  ctx.moveTo(295, 1240);
  ctx.bezierCurveTo(328, 1085, 355, 955, 362, 865);

  // Hypothenar (pinky-side palm edge)
  ctx.bezierCurveTo(352, 790, 338, 725, 316, 662);

  // Pinky finger (slimmer and shorter, natural slight curve)
  ctx.bezierCurveTo(272, 618, 224, 578, 192, 544);
  ctx.bezierCurveTo(174, 524, 160, 502, 152, 484);
  ctx.bezierCurveTo(144, 466, 164, 448, 184, 462);
  ctx.bezierCurveTo(210, 480, 242, 512, 274, 542);
  ctx.bezierCurveTo(304, 570, 328, 590, 346, 602);

  // Webbing between pinky & ring
  ctx.bezierCurveTo(358, 608, 370, 600, 368, 584);

  // Ring finger (medium-slim, natural knuckle contour)
  ctx.bezierCurveTo(350, 520, 332, 456, 314, 398);
  ctx.bezierCurveTo(300, 352, 286, 316, 280, 286);
  ctx.bezierCurveTo(274, 256, 314, 244, 328, 274);
  ctx.bezierCurveTo(344, 310, 360, 354, 376, 406);
  ctx.bezierCurveTo(392, 460, 406, 506, 420, 544);

  // Webbing between ring & middle
  ctx.bezierCurveTo(428, 558, 442, 556, 446, 540);

  // Middle finger (tallest, balanced thickness)
  ctx.bezierCurveTo(448, 474, 446, 400, 446, 328);
  ctx.bezierCurveTo(446, 276, 444, 236, 446, 206);
  ctx.bezierCurveTo(448, 170, 498, 168, 502, 206);
  ctx.bezierCurveTo(506, 244, 506, 288, 510, 346);
  ctx.bezierCurveTo(514, 414, 518, 484, 522, 540);

  // Webbing between middle & index
  ctx.bezierCurveTo(528, 556, 544, 556, 552, 542);

  // Index finger (fuller/sturdier than ring & pinky, natural gentle curve)
  ctx.bezierCurveTo(570, 484, 588, 418, 608, 354);
  ctx.bezierCurveTo(620, 314, 632, 278, 642, 250);
  ctx.bezierCurveTo(652, 214, 704, 224, 698, 262);
  ctx.bezierCurveTo(690, 304, 678, 354, 664, 410);
  ctx.bezierCurveTo(648, 472, 630, 532, 616, 584);

  // Deep organic saddle webbing between index & thumb
  ctx.bezierCurveTo(622, 632, 646, 690, 684, 698);
  ctx.bezierCurveTo(714, 704, 742, 678, 770, 640);

  // Thumb (fuller fleshy pad, realistic IP joint bend)
  ctx.bezierCurveTo(796, 606, 828, 580, 864, 570);
  ctx.bezierCurveTo(896, 562, 914, 590, 892, 618);
  ctx.bezierCurveTo(866, 652, 842, 688, 814, 728);

  // Outer thumb MCP knuckle & thenar eminence curving to wrist
  ctx.bezierCurveTo(790, 760, 772, 788, 738, 818);
  ctx.bezierCurveTo(698, 854, 648, 884, 622, 932);
  ctx.bezierCurveTo(598, 974, 584, 1036, 568, 1116);
  ctx.bezierCurveTo(558, 1166, 550, 1208, 542, 1240);

  ctx.closePath();
}

function renderBlurredMask(width, height, blurPx, drawFn) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, width, height);
  ctx.save();
  if (blurPx > 0) {
    ctx.filter = `blur(${blurPx}px)`;
  }
  ctx.scale(width / 1000, height / 1200);
  drawFn(ctx);
  ctx.restore();
  return ctx.getImageData(0, 0, width, height).data;
}

/**
 * Packs 3 true Gaussian blur levels + anatomical contact map into RGBA channels:
 * - R: sharp contact (4px blur)
 * - G: medium diffusion (22px blur)
 * - B: heavy frosted mist (56px blur)
 * - A: contact pressure map (fingertips & lower palm heel = 1.0, forearm = 0.0)
 */
function createHandTexture() {
  const width = 512;
  const height = 640;

  const drawSolidHand = (ctx) => {
    traceHandPath(ctx);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  };

  // Sharp, medium, and heavy Gaussian blurs (restoring dreamy zoom-in blur transition)
  const sharpData = renderBlurredMask(width, height, 2.5, drawSolidHand);
  const medData = renderBlurredMask(width, height, 14, drawSolidHand);
  const heavyData = renderBlurredMask(width, height, 28, drawSolidHand);

  // Contact map: fingertips & palm press glass; mid-finger segments arch away (more blurred)
  const contactData = renderBlurredMask(width, height, 22, (ctx) => {
    const spots = [
      // Fingertips only (pinky, ring, middle, index, thumb)
      [172, 478, 54, 1.0],
      [304, 272, 58, 1.0],
      [475, 198, 62, 1.0],
      [668, 248, 62, 1.0],
      [855, 598, 64, 1.0],
      // Dominant palm & heel of palm
      [500, 645, 175, 0.98],
      [505, 765, 155, 0.9],
    ];

    spots.forEach(([cx, cy, r, strength]) => {
      const g = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
      g.addColorStop(0, `rgba(255,255,255,${strength})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    });
  });

  const packed = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const idx = i * 4;
    packed[idx] = sharpData[idx + 3];
    packed[idx + 1] = medData[idx + 3];
    packed[idx + 2] = heavyData[idx + 3];
    packed[idx + 3] = contactData[idx + 3];
  }

  const texture = new THREE.DataTexture(packed, width, height, THREE.RGBAFormat);
  texture.flipY = true;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  precision highp float;

  varying vec2 vUv;

  uniform sampler2D uHandMap;
  uniform vec2 uResolution;
  uniform vec2 uHandOffset;
  uniform float uHandScale;
  uniform float uHandRotation;
  uniform float uZoom;

  vec2 toHandUv(vec2 screenUv, vec2 handAspect) {
    vec2 p = screenUv - vec2(0.5, 0.0);
    p.x *= uResolution.x / uResolution.y;

    p -= uHandOffset;

    float c = cos(uHandRotation);
    float s = sin(uHandRotation);
    vec2 pivot = vec2(0.0, 0.45);
    p -= pivot;
    p = mat2(c, -s, s, c) * p;
    p += pivot;

    p /= uHandScale;

    vec2 uv;
    uv.x = p.x / handAspect.x + 0.5;
    uv.y = p.y / handAspect.y;
    return uv;
  }

  void main() {
    // Balanced aspect so fingers look naturally full without looking wide
    vec2 handAspect = vec2(0.70, 0.96);
    vec2 uv = toHandUv(vUv, handAspect);

    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
      gl_FragColor = vec4(0.0);
      return;
    }

    vec4 data = texture2D(uHandMap, uv);
    float sharpMask = data.r;
    float medMask = data.g;
    float heavyMask = data.b;
    float contact = data.a;

    // Arm naturally recedes backward from the glass toward the bottom
    float armDepth = smoothstep(0.06, 0.46, uv.y);

    // At rest: soft misty silhouette; on zoom: fingertips & palm press sharply while mid-fingers stay softer
    float proximity = mix(0.28, 1.0, uZoom);
    float localSharpness = clamp(contact * (0.55 + 0.45 * uZoom) + mix(0.05, 0.25, uZoom), 0.0, 1.0);
    localSharpness *= armDepth;

    // Smoothly blend between heavy mist -> medium diffusion -> sharp contact
    float wSharp = smoothstep(0.38, 0.88, localSharpness);
    float wMed = smoothstep(0.08, 0.54, localSharpness) * (1.0 - wSharp);
    float wHeavy = 1.0 - wSharp - wMed;

    float silhouette = sharpMask * wSharp + medMask * wMed + heavyMask * wHeavy;

    // Natural conical fade along the lower wrist/forearm reaching 0.0 cleanly before texture edge
    float bottomFade = smoothstep(0.04, 0.28, uv.y);
    float alpha = silhouette * mix(0.84, 1.0, uZoom) * bottomFade;

    // Deep, near-black shadow at contact points so it feels pressed against the glass
    vec3 mistColor = vec3(0.055, 0.058, 0.065);
    vec3 contactColor = vec3(0.008, 0.006, 0.008);
    vec3 color = mix(mistColor, contactColor, clamp(wSharp * 0.85 + proximity * 0.35, 0.0, 1.0));

    gl_FragColor = vec4(color, alpha);
  }
`;

export default function FrostedHand3D({ onZoomChange }) {
  const mountRef = useRef(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);

    const handTexture = createHandTexture();

    const uniforms = {
      uHandMap: { value: handTexture },
      uResolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
      uHandOffset: { value: new THREE.Vector2(0, -0.06) },
      uHandScale: { value: 1.05 },
      uHandRotation: { value: 0 },
      uZoom: { value: 0 },
    };

    const material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms,
      transparent: true,
      depthWrite: false,
    });

    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    scene.add(quad);

    const state = {
      targetX: 0,
      targetY: -0.06,
      targetRot: 0.1,
      proximity: 0,
      isPressed: false,
    };

    let scrollTimeout = null;
    let animFrameId = null;
    const clock = new THREE.Clock();

    const applyProximity = (target, duration = 0.5) => {
      const clamped = Math.max(0, Math.min(1, target));
      onZoomChange?.(clamped, duration);

      gsap.to(state, {
        proximity: clamped,
        duration,
        ease: clamped > 0.5 ? 'power3.out' : 'sine.inOut',
        overwrite: 'auto',
      });
    };

    const handleMouseMove = (e) => {
      const aspect = window.innerWidth / window.innerHeight;
      const normX = e.clientX / window.innerWidth - 0.5;
      const normY = e.clientY / window.innerHeight - 0.5;

      state.targetX = normX * aspect * 0.65;
      // Stay anchored at bottom for middle/bottom; reach upward when cursor is near top
      state.targetY = normY < -0.15 ? -0.06 - (normY + 0.15) * 0.28 : -0.06;
      state.targetRot = 0.1 - normX * 0.22;
    };

    const handlePointerDown = (e) => {
      state.isPressed = true;
      clearTimeout(scrollTimeout);
      if (e.clientY < window.innerHeight * 0.35) {
        state.targetY = 0.04;
      }
      applyProximity(1, 0.45);
    };

    const handlePointerUp = () => {
      state.isPressed = false;
      state.targetY = -0.06;
      applyProximity(0, 1.2);
    };

    const handleWheel = () => {
      if (state.proximity < 1) {
        applyProximity(1, 0.45);
      }
      clearTimeout(scrollTimeout);
      scrollTimeout = setTimeout(() => {
        if (!state.isPressed) {
          applyProximity(0, 1.4);
        }
      }, 700);
    };

    const handleResize = () => {
      renderer.setSize(window.innerWidth, window.innerHeight);
      uniforms.uResolution.value.set(window.innerWidth, window.innerHeight);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    window.addEventListener('wheel', handleWheel, { passive: true });
    window.addEventListener('resize', handleResize);

    const renderLoop = () => {
      const t = clock.getElapsedTime();

      const tremorX = state.proximity > 0.5 ? (Math.random() - 0.5) * 0.008 : 0;
      const breathingY = Math.sin(t * 1.4) * 0.012;

      uniforms.uHandOffset.value.x +=
        (state.targetX + tremorX - uniforms.uHandOffset.value.x) * 0.12;
      uniforms.uHandOffset.value.y +=
        (state.targetY + breathingY - uniforms.uHandOffset.value.y) * 0.12;
      uniforms.uHandRotation.value +=
        (state.targetRot - uniforms.uHandRotation.value) * 0.1;

      uniforms.uZoom.value = state.proximity;
      uniforms.uHandScale.value = 1.05 + state.proximity * 0.24;

      renderer.render(scene, camera);
      animFrameId = requestAnimationFrame(renderLoop);
    };

    renderLoop();

    return () => {
      cancelAnimationFrame(animFrameId);
      clearTimeout(scrollTimeout);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      window.removeEventListener('wheel', handleWheel);
      window.removeEventListener('resize', handleResize);
      handTexture.dispose();
      material.dispose();
      quad.geometry.dispose();
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [onZoomChange]);

  return <div ref={mountRef} className="pointer-events-none absolute inset-0" />;
}
