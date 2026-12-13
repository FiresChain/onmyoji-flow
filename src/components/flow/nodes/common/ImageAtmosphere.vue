<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import type { ImageEffect } from "@/ts/schema";

type Particle = [x: number, y: number, width: number, angle?: number];
type AnimatedImageEffect = Exclude<ImageEffect, "still">;
type Atmosphere = {
  particles: Particle[];
  light?: string;
  duration: number;
  direction?: PlaybackDirection;
  frames: Keyframe[];
};

const atmospheres: Record<AnimatedImageEffect, Atmosphere> = {
  moon: {
    light:
      "radial-gradient(ellipse 6% 19% at 66% 62%, #ffbb50b5, transparent), radial-gradient(ellipse 6% 19% at 87.5% 60%, #ffb047cc, transparent), radial-gradient(ellipse 15% 4% at 76% 84%, #ffdb826b, transparent)",
    particles: [
      [65, 62, 9],
      [72, 36, 7],
      [79, 75, 12],
      [84, 51, 8],
      [90, 34, 11],
      [94, 69, 7],
    ],
    duration: 6400,
    direction: "alternate",
    frames: [
      { transform: "translate(0, 0)", opacity: 0.35 },
      { transform: "translate(-14px, -18px) scale(1.6)", opacity: 0.95 },
      { transform: "translate(19px, -45px)", opacity: 0.45 },
    ],
  },
  sakura: {
    particles: [
      [62, 30, 14, -50],
      [70, 15, 10, 55],
      [77, 51, 14, 30],
      [84, 26, 16, -26],
      [87, 62, 12, 13],
      [95, 36, 13, -55],
    ],
    duration: 8700,
    frames: [
      {
        transform: "translate(54px, -99px) rotate(-64deg) scale(1.25)",
        opacity: 0,
      },
      {
        transform: "translate(9px, -48px) rotate(-20deg) scale(.38,1.35)",
        opacity: 0.75,
        offset: 0.3,
      },
      {
        transform: "translate(16px, 10px) rotate(38deg) scale(1.6)",
        opacity: 0.85,
        offset: 0.55,
      },
      {
        transform: "translate(-65px, 128px) rotate(120deg) scale(.55,1.2)",
        opacity: 0,
      },
    ],
  },
  ink: {
    particles: [
      [66, 40, 21, -6],
      [72, 34, 25, 8],
      [76, 42, 18, -8],
      [84, 33, 14, -2],
    ],
    duration: 9300,
    direction: "alternate",
    frames: [
      { transform: "translate(-94px, -57px) scaleY(0.95)", opacity: 0.55 },
      { transform: "translate(-72px, -65px) scaleY(0.72)", opacity: 0.75 },
      { transform: "translate(-47px, -71px) scaleY(1)", opacity: 0.55 },
    ],
  },
  palace: {
    light:
      "radial-gradient(ellipse 6% 26% at 83.4% 15%, #ffb849a8, transparent), radial-gradient(ellipse 6% 26% at 96.2% 34%, #ffb84999, transparent), radial-gradient(ellipse 15% 12% at 73% 68%, #ffc25165, transparent)",
    particles: [
      [64, 74, 7],
      [71, 56, 12],
      [78, 72, 10],
      [86, 51, 15],
      [92, 77, 7],
      [95, 62, 10],
    ],
    duration: 7900,
    frames: [
      { transform: "translate(-18px, 42px)", opacity: 0 },
      {
        transform: "translate(-7px, 11px) scale(1.5)",
        opacity: 0.77,
        offset: 0.45,
      },
      {
        transform: "translate(4px, -43px) scale(1.35)",
        opacity: 0.66,
        offset: 0.7,
      },
      { transform: "translate(-3px, -99px)", opacity: 0 },
    ],
  },
  white: {
    particles: [
      [62, 42, 44, -8],
      [73, 52, 62, -8],
      [79, 28, 47, -8],
      [86, 68, 65, -8],
      [91, 47, 33, -8],
    ],
    duration: 4700,
    frames: [
      { transform: "translate(38px, -7px) scaleX(0.8)", opacity: 0 },
      {
        transform: "translate(-5px, 1px) scale(1.15,2.6)",
        opacity: 0.6,
        offset: 0.5,
      },
      { transform: "translate(-60px, 12px) scaleX(0.85)", opacity: 0 },
    ],
  },
  pulse: {
    light:
      "radial-gradient(ellipse 7% 22% at 74% 34%, #c1f0fff0, transparent), radial-gradient(ellipse 12% 25% at 89% 58%, #9665fb8c, transparent), radial-gradient(ellipse 10% 15% at 63% 66%, #00c5ff44, transparent)",
    particles: [
      [62, 55, 10, 19],
      [71, 33, 16, -20],
      [79, 67, 21, -8],
      [85, 37, 12, 19],
      [90, 58, 17, -5],
      [94, 24, 9, -18],
    ],
    duration: 7300,
    direction: "alternate",
    frames: [
      { transform: "translate(-17px, 10px) scale(0.8)", opacity: 0.32 },
      { transform: "translate(0, 1px) scale(1.45)", opacity: 0.83 },
      { transform: "translate(19px, -17px) scale(0.87)", opacity: 0.43 },
    ],
  },
};

const { effect } = defineProps<{ effect: AnimatedImageEffect }>();
const atmosphere = atmospheres[effect];
const overlay = ref<HTMLDivElement>();
const animations: Animation[] = [];
let reducedMotion: MediaQueryList | undefined;

function stopMotion() {
  animations.splice(0).forEach((animation) => animation.cancel());
}

function syncMotion() {
  stopMotion();
  if (reducedMotion?.matches) return;
  // LogicFlow snapshots clone the markup. DOM animations leave the clone at
  // the fixed, unanimated positions, regardless of when the export starts.
  const light = overlay.value?.querySelector<HTMLElement>(".light");
  if (light?.animate) {
    animations.push(
      light.animate(
        [
          { opacity: 0.04 },
          { opacity: 0.67 },
          { opacity: 0.25 },
          { opacity: 0.75 },
        ],
        {
          duration: 5100,
          direction: "alternate",
          iterations: Infinity,
          easing: "ease-in-out",
        },
      ),
    );
  }
  overlay.value?.querySelectorAll("svg").forEach((particle, index) => {
    if (typeof particle.animate !== "function") return;
    const duration = atmosphere.duration + index * 270;
    animations.push(
      particle.animate(atmosphere.frames, {
        duration,
        delay: -duration * ((index + 1) / (atmosphere.particles.length + 1)),
        easing: "ease-in-out",
        direction: atmosphere.direction ?? "normal",
        iterations: Infinity,
      }),
    );
  });
}

onMounted(() => {
  reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  reducedMotion?.addEventListener?.("change", syncMotion);
  syncMotion();
});

onBeforeUnmount(() => {
  reducedMotion?.removeEventListener?.("change", syncMotion);
  stopMotion();
});
</script>

<template>
  <div ref="overlay" class="image-atmosphere" aria-hidden="true">
    <span
      v-if="atmosphere.light"
      class="light"
      :style="{ background: atmosphere.light }"
    />
    <span
      v-for="([x, y, width, angle], index) in atmosphere.particles"
      :key="index"
      class="particle"
      :style="{
        left: `${x}%`,
        top: `${y}%`,
        width: `${width}px`,
        rotate: `${angle || 0}deg`,
      }"
    >
      <svg viewBox="0 0 24 16" focusable="false" stroke="none">
        <g v-if="effect === 'moon'" fill="#ffebaf">
          <circle cx="12" cy="8" r="7" opacity=".18" />
          <path
            d="M12 2Q12.8 7.2 18 8Q12.8 8.8 12 14Q11.2 8.8 6 8Q11.2 7.2 12 2Z"
          />
        </g>
        <g v-else-if="effect === 'sakura'">
          <path
            d="M3 10Q3 2 13 2Q17 2 20 6L16 7L20 9Q15 17 3 10Z"
            fill="#f8b1c4"
          />
          <path d="M3.5 10Q9 7 15 7" fill="none" stroke="#ffe5e8" />
        </g>
        <path
          v-else-if="effect === 'ink'"
          d="M2 7Q7.5 4.2 11 9.5Q14 9.1 16 6.5Q18 4.5 22 4.6Q17 6.5 16.2 10.1Q13 12.4 10.5 11Q7 7.3 2 7Z"
          fill="#394d43"
          stroke="#e1e8d7"
          stroke-width=".35"
        />
        <g v-else-if="effect === 'palace'" fill="#ffbd62">
          <ellipse cx="12" cy="8" rx="7.5" ry="7" opacity=".2" />
          <path
            d="M7 6.5Q8 3 12 3Q16 3 17 6.5L16 11H8Z"
            stroke="#ffdba2"
            stroke-width=".6"
          />
          <path d="M9 11H15M12 11V14" stroke="#ffdba2" stroke-width=".75" />
        </g>
        <g v-else-if="effect === 'white'" fill="#ffda9b">
          <path d="M0 8.15Q11 7.5 17 7.6L24 7.95L17 8.2Z" />
          <path d="M6 9.4L16 9.14L21 9.3Z" opacity=".45" />
        </g>
        <g v-else-if="effect === 'pulse'">
          <path
            d="M2 12Q9 12.7 10 7.6Q11 4.1 18 3.5Q20 3 20 1Q24 3.3 22 6.2Q21 8.1 17.8 8.5Q14.7 8.8 14 10.6Q10 16 2 12Z"
            fill="#7775f2"
            opacity=".78"
          />
          <path
            d="M8 12Q11 10.8 12.5 8Q14 5.6 19.5 5.4Q21 5.4 22 4Q22 7.5 18 8Q15 8.9 14 10.5Q11 13.5 8 12Z"
            fill="#afddff"
          />
        </g>
      </svg>
    </span>
  </div>
</template>

<style scoped>
.image-atmosphere {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}

.light {
  position: absolute;
  inset: 0;
  opacity: 0;
  mix-blend-mode: screen;
}

.particle {
  position: absolute;
  transform: translate(-50%, -50%);
}

.particle svg {
  display: block;
  width: 100%;
  height: auto;
  opacity: 0.7;
}
</style>
