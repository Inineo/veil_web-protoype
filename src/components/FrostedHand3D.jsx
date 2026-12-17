import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import gsap from 'gsap';
import handRefImg from '../assets/hand_ref.png';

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
  drawFn(ctx, width, height);
  ctx.restore();
  return ctx.getImageData(0, 0, width, height).data;
}

/**
 * Packs 3 true Gaussian blur levels from the exact reference silhouette + contact map:
 * - R: sharp contact (2.5px blur)
 * - G: medium diffusion (14px blur)
 * - B: heavy frosted mist (28px blur)
 * - A: contact pressure map (fingertips & palm = 1.0, mid-fingers & forearm = softer)
 */
function createHandTextureFromImage(img) {
  const width = 512;
  const height = 640;

  const drawRefHand = (ctx, w, h) => {
    ctx.drawImage(img, 0, 0, w, h);
  };

  const sharpData = renderBlurredMask(width, height, 2.0, drawRefHand);
  const medData = renderBlurredMask(width, height, 8.0, drawRefHand);
  const heavyData = renderBlurredMask(width, height, 18.0, drawRefHand);

  // Contact map aligned to the exact fingertips & palm of hand_ref.png (in 1000x1200 space)
  const contactData = renderBlurredMask(width, height, 22, (ctx, w, h) => {
    ctx.scale(w / 1000, h / 1200);
    const spots = [
      // Thumb, Index, Middle, Ring, Pinky tips
      [125, 705, 68, 1.0],
      [255, 255, 68, 1.0],
      [435, 145, 70, 1.0],
      [624, 200, 68, 1.0],
      [815, 375, 64, 1.0],
      // Subtle mid-finger presence so fingers aren't overly blurred
      [300, 390, 58, 0.72],
      [455, 310, 60, 0.72],
      [605, 350, 58, 0.72],
      [740, 480, 55, 0.72],
      // Dominant palm & heel of palm
      [510, 680, 185, 0.98],
      [535, 815, 160, 0.88],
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
  uniform float uHasMap;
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
    if (uHasMap < 0.5) {
      gl_FragColor = vec4(0.0);
      return;
    }

    vec2 handAspect = vec2(0.76, 0.96);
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

    // At rest: soft misty silhouette; on zoom: fingers & palm press clearly without excessive blur
    float proximity = mix(0.32, 1.0, uZoom);
    float localSharpness = clamp(contact * (0.55 + 0.45 * uZoom) + mix(0.10, 0.42, uZoom), 0.0, 1.0);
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

    const uniforms = {
      uHandMap: { value: null },
      uHasMap: { value: 0 },
      uResolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
      uHandOffset: { value: new THREE.Vector2(0, -0.06) },
      uHandScale: { value: 1.05 },
      uHandRotation: { value: 0 },
      uZoom: { value: 0 },
    };

    let handTexture = null;
    let isDisposed = false;
    const img = new Image();
    img.src = handRefImg;
    img.onload = () => {
      if (isDisposed) return;
      handTexture = createHandTextureFromImage(img);
      uniforms.uHandMap.value = handTexture;
      uniforms.uHasMap.value = 1;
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
      targetRot: 0,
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
      state.targetY = normY < -0.15 ? -0.06 - (normY + 0.15) * 0.28 : -0.06;
      state.targetRot = -normX * 0.22;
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
      uniforms.uHandScale.value = 0.96 + state.proximity * 0.14;

      renderer.render(scene, camera);
      animFrameId = requestAnimationFrame(renderLoop);
    };

    renderLoop();

    return () => {
      isDisposed = true;
      cancelAnimationFrame(animFrameId);
      clearTimeout(scrollTimeout);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      window.removeEventListener('wheel', handleWheel);
      window.removeEventListener('resize', handleResize);
      if (handTexture) handTexture.dispose();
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
